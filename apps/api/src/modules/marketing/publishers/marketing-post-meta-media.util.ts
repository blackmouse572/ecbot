/** How long a Meta media container may take before it can be published. */
export const MEDIA_READY_POLLS = 10;
export const MEDIA_READY_INTERVAL_MS = 3000;

/**
 * Instagram and Threads build a container asynchronously; publishing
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
            throw new Error(`the post could not be processed (${s})`);
        }
        await sleep(MEDIA_READY_INTERVAL_MS);
    }
    throw new Error('the post took too long to get ready');
}

export const sleepMs = (ms: number) =>
    new Promise<void>(resolve => setTimeout(resolve, ms));

/** How many times to ask, after a refused publish, whether the post went live. */
export const PUBLISH_CHECK_POLLS = 3;

/**
 * Instagram and Threads can answer a publish call with an error while the
 * post still goes live. Before calling it failed (and Thử lại posting it a
 * second time), ask the container: PUBLISHED means it is on the channel.
 * The media id is not in that answer, so the container id stands in for it.
 */
export async function publishOrConfirm(
    publish: () => Promise<{ id: string }>,
    containerId: string,
    status: () => Promise<string | undefined>,
    sleep: (ms: number) => Promise<void>
): Promise<{ id: string; confirmed?: boolean }> {
    try {
        return await publish();
    } catch (error: unknown) {
        for (let i = 0; i < PUBLISH_CHECK_POLLS; i++) {
            const s = await status().catch(() => undefined);
            if (s === 'PUBLISHED') return { id: containerId, confirmed: true };
            if (s === 'ERROR' || s === 'EXPIRED') break;
            if (i < PUBLISH_CHECK_POLLS - 1)
                await sleep(MEDIA_READY_INTERVAL_MS);
        }
        throw error;
    }
}
