import { createHash, timingSafeEqual } from 'crypto';

/**
 * Constant-time compare of a secret a caller sent. Both sides are hashed to one
 * length first: timingSafeEqual throws on a mismatch, which leaks the length.
 */
export function sameSecret(given: string, expected: string): boolean {
    if (!given || !expected) return false;
    const a = createHash('sha256').update(given).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
}
