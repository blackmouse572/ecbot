import { createCipheriv, createHash, randomBytes } from 'crypto';

// 43 characters, as WeChat's admin generates it.
export const AES_KEY = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
export const APP_ID = 'wx1234567890abcdef';

/** What WeChat does in safe mode: random(16) | length | message | appId,
 *  PKCS#7 padded to 32 bytes, AES-256-CBC with the key's first 16 bytes. */
export function encryptLikeWechat(
    message: string,
    aesKey = AES_KEY,
    appId = APP_ID
): string {
    const key = Buffer.from(`${aesKey}=`, 'base64');
    const msg = Buffer.from(message, 'utf8');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(msg.length);
    const plain = Buffer.concat([
        randomBytes(16),
        len,
        msg,
        Buffer.from(appId, 'utf8'),
    ]);
    const pad = 32 - (plain.length % 32);
    const padded = Buffer.concat([plain, Buffer.alloc(pad, pad)]);
    const cipher = createCipheriv('aes-256-cbc', key, key.subarray(0, 16));
    cipher.setAutoPadding(false);
    return Buffer.concat([cipher.update(padded), cipher.final()]).toString(
        'base64'
    );
}

export function sha1Sorted(...parts: string[]): string {
    return createHash('sha1')
        .update([...parts].sort().join(''))
        .digest('hex');
}
