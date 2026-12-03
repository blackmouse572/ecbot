/** How long a Meta media container may take before it can be published. */
export const MEDIA_READY_POLLS = 10;
export const MEDIA_READY_INTERVAL_MS = 3000;

/**
 * Instagram and Threads build a picture container asynchronously; publishing
 * it before it is FINISHED fails. Polls its status a bounded number of times;
 * a status it cannot read counts as not ready yet.
 */
export async function waitForMediaReady(
    status: () => Promise<string | undefined>,
    sleep: (ms: number) => Promise<void>
): Promise<void> {
    for (let i = 0; i < MEDIA_READY_POLLS; i++) {
        const s = await status();
        if (s === 'FINISHED' || s === 'PUBLISHED') return;
        if (s === 'ERROR' || s === 'EXPIRED') {
            throw new Error(`the picture could not be processed (${s})`);
        }
        await sleep(MEDIA_READY_INTERVAL_MS);
    }
    throw new Error('the picture took too long to process');
}

export const sleepMs = (ms: number) =>
    new Promise<void>(resolve => setTimeout(resolve, ms));
