export const API_KEY_X_TYPE_META_KEY = 'ApiKeyXTypeMetaKey';

/**
 * A validated x-api-key is remembered per instance for this long, so the guard
 * does not query the database on every request. Deactivating or rotating a key
 * takes up to this long to reach every instance.
 */
export const API_KEY_CACHE_TTL_MS = 60_000;
export const API_KEY_CACHE_MAX_ENTRIES = 1_000;

/**
 * Behind each instance's minute-long copy, keys are shared through the cache
 * store (Redis) for this long, so the Cloud Tasks and edge calls that arrive
 * all day do not read the database every minute and keep it from scaling to
 * zero. ApiKeyService clears the shared copy on every change to a key, so a
 * switched-off or rotated key still stops working within API_KEY_CACHE_TTL_MS.
 */
export const API_KEY_SHARED_CACHE_TTL_MS = 60 * 60 * 1000;
export const API_KEY_SHARED_CACHE_KEY_PREFIX = 'api-key';
