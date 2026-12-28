/**
 * A shared file apps/ai reads from its export link (Google Sheets, Docs,
 * Slides), not by crawling. Keep in step with apps/ai `links/google.py`.
 */
const SHARED_FILE_URL =
    /^https?:\/\/docs\.google\.com\/(spreadsheets|document|presentation)\/d\/[A-Za-z0-9_-]{6,}/;

export function isSharedFileUrl(url: unknown): boolean {
    return typeof url === 'string' && SHARED_FILE_URL.test(url.trim());
}
