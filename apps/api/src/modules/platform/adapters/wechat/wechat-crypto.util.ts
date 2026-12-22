import { createDecipheriv, createHash, timingSafeEqual } from 'crypto';

/**
 * WeChat signs a callback with the sha1 of its sorted parts: token,
 * timestamp and nonce, plus the encrypted body in safe mode
 * (`msg_signature`). Both sides are hashed to a fixed length before the
 * timing-safe compare.
 */
export function isWechatSignature(
    signature: string | undefined,
    parts: (string | undefined)[]
): boolean {
    if (!signature || parts.some(p => !p)) return false;
    const expected = createHash('sha1')
        .update([...(parts as string[])].sort().join(''))
        .digest('hex');
    const a = createHash('sha256').update(signature.toLowerCase()).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
}

/**
 * Opens a safe-mode message: AES-256-CBC with the key's first 16 bytes as
 * IV, PKCS#7 padded to 32 bytes, laid out as random(16) | length (4 bytes,
 * big-endian) | message | appId. Throws when the message was not sealed
 * with this key for this app.
 */
export function decryptWechatMessage(
    encrypted: string,
    encodingAesKey: string,
    appId: string
): string {
    const key = Buffer.from(`${encodingAesKey}=`, 'base64');
    if (key.length !== 32) throw new Error('WeChat EncodingAESKey is invalid');
    const decipher = createDecipheriv('aes-256-cbc', key, key.subarray(0, 16));
    decipher.setAutoPadding(false);
    const padded = Buffer.concat([
        decipher.update(Buffer.from(encrypted, 'base64')),
        decipher.final(),
    ]);
    const pad = padded[padded.length - 1];
    if (pad < 1 || pad > 32) throw new Error('WeChat message padding is bad');
    const plain = padded.subarray(0, padded.length - pad);
    if (plain.length < 20) throw new Error('WeChat message is too short');
    const length = plain.readUInt32BE(16);
    const end = 20 + length;
    if (end > plain.length) throw new Error('WeChat message length is bad');
    if (plain.subarray(end).toString('utf8') !== appId) {
        throw new Error('WeChat message is for another app');
    }
    return plain.subarray(20, end).toString('utf8');
}
