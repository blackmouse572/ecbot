export const USER_GUARD_EMAIL_VERIFIED_META_KEY =
    'UserGuardEmailVerifiedMetaKey';

// Version of the Terms of Service and Privacy Policy a new user accepts at
// sign-up (the effective date on the docs pages). Bump it when either changes.
export const USER_TERMS_VERSION = '2026-10-08';

// Whether existing users are asked to accept USER_TERMS_VERSION after login.
// Off while the Terms and Privacy Policy are drafts: consent to a draft binds
// no one and would need asking again. Turn it on, together with a new
// USER_TERMS_VERSION, once counsel signs the documents off.
export const USER_TERMS_PROMPT_ENABLED: boolean = false;

/**
 * The user guard keeps the signed-in user (with role and country) per instance
 * for this long instead of loading it on every request. Blocking a user or
 * changing their role takes up to this long to reach every instance.
 */
export const USER_GUARD_CACHE_TTL_MS = 30_000;
export const USER_GUARD_CACHE_MAX_ENTRIES = 5_000;

/**
 * The only avatar URLs a user can set on their profile without uploading:
 * the app's preset faces, DiceBear "thumbs" with a seed and hex colours.
 */
export const USER_PRESET_AVATAR_PATTERN =
    /^https:\/\/api\.dicebear\.com\/10\.x\/thumbs\/svg\?seed=[a-z]+&backgroundColor=[0-9a-f]{6}(,[0-9a-f]{6})*&shapeColor=[0-9a-f]{6}(,[0-9a-f]{6})*$/;
