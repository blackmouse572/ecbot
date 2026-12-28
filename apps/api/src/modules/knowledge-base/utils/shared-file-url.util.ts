/**
 * A shared link apps/ai reads directly (Google Sheets, Docs, Slides through
 * their export links, Notion pages through Notion's page API, Airtable shared views, OneDrive
 * Word and Excel files through a guest token), not by
 * crawling. Keep in step with apps/ai `links/`.
 */
const SHARED_FILE_URL =
    /^https?:\/\/docs\.google\.com\/(spreadsheets|document|presentation)\/d\/[A-Za-z0-9_-]{6,}/;
const NOTION_URL =
    /^https?:\/\/((www\.)?notion\.so|[a-z0-9-]+\.notion\.site)\/[^?#]*([0-9a-f]{32}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})/i;

const AIRTABLE_URL =
    /^https?:\/\/(www\.)?airtable\.com\/(embed\/)?(app[A-Za-z0-9]{14}\/)?shr[A-Za-z0-9]{14}([/?#]|$)/;

// The letter says what opens the file: w Word, x Excel.
const ONEDRIVE_URL =
    /^https?:\/\/(1drv\.ms\/[wx]\/|onedrive\.live\.com\/:[wx]:\/)\S+/;

export function isSharedFileUrl(url: unknown): boolean {
    if (typeof url !== 'string') {
        return false;
    }
    const link = url.trim();
    return (
        SHARED_FILE_URL.test(link) ||
        NOTION_URL.test(link) ||
        AIRTABLE_URL.test(link) ||
        ONEDRIVE_URL.test(link)
    );
}
