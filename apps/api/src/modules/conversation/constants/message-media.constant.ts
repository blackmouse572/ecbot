export const MESSAGE_MEDIA_KEY_PREFIX = 'conversations';

/**
 * Stored media links are signed as of the start of this window, so every
 * read in one window returns the same link and the inbox poll no longer
 * swaps photo, voice and video sources.
 */
export const MESSAGE_MEDIA_LINK_WINDOW_SECONDS = 30 * 60;

/** How long a stored media link lasts: two windows, so a link handed out
 *  at the end of a window still works for at least one window. */
export const MESSAGE_MEDIA_LINK_TTL_SECONDS =
    2 * MESSAGE_MEDIA_LINK_WINDOW_SECONDS;

/**
 * Largest inbound image we download and store; bigger ones keep their
 * platform link only. KEEP IN SYNC with apps/ai `VISION_MAX_IMAGE_BYTES` —
 * a stored image larger than that would never be described.
 */
export const MESSAGE_MEDIA_MAX_BYTES = 5 * 1024 * 1024;

export const MESSAGE_MEDIA_EXTENSIONS: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
};

/** A chat message (preview, widget, inbox reply) carries either one file or
 *  up to this many photos, like Messenger. */
export const CHAT_UPLOAD_MAX_IMAGES = 10;

/** Most attachments one chat message may list. */
export const CHAT_UPLOAD_MAX_FILES = CHAT_UPLOAD_MAX_IMAGES;

/** Largest non-image file a person may attach in a chat we host. */
export const CHAT_UPLOAD_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** Documents a person may attach in a chat we host, by mime, with the
 *  extension the stored copy gets. Images use MESSAGE_MEDIA_EXTENSIONS. */
export const CHAT_UPLOAD_FILE_EXTENSIONS: Record<string, string> = {
    'application/pdf': 'pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        'docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'text/plain': 'txt',
    'text/csv': 'csv',
};

/** Where preview chat uploads live, one folder per chatbot. */
export const PREVIEW_MEDIA_KEY_PREFIX = 'preview-media';
