import { KnowledgeLinkUpdateService } from '@app/modules/knowledge-base/services/knowledge-link-update.service';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '@app/modules/knowledge-base/enums/knowledge-base-item-status.enum';
import {
    KNOWLEDGE_LINK_UPDATE_BATCH,
    KNOWLEDGE_LINK_UPDATE_DAYS,
} from '@app/modules/knowledge-base/constants/knowledge-ingest.constant';

describe('KnowledgeLinkUpdateService', () => {
    const findLinkIdsDueForUpdate = jest.fn();
    const updateStatus = jest.fn().mockResolvedValue(undefined);
    const enqueueLinkUpdate = jest.fn().mockResolvedValue(undefined);
    const service = new KnowledgeLinkUpdateService(
        { findLinkIdsDueForUpdate } as any,
        { updateStatus } as any,
        { enqueueLinkUpdate } as any
    );
    const sharedFile = (metadata: Record<string, any> = {}) =>
        ({
            id: 'item-1',
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
            metadata: { link: { provider: 'google_sheets' }, ...metadata },
        }) as any;

    beforeEach(() => jest.clearAllMocks());

    it('queues the files last read a week ago, once per item and day', async () => {
        findLinkIdsDueForUpdate.mockResolvedValue(['item-1', 'item-2']);
        const now = new Date('2026-12-28T02:00:00.000Z');

        await expect(service.enqueueDue(now)).resolves.toBe(2);

        const [checkedBefore, limit] = findLinkIdsDueForUpdate.mock.calls[0];
        expect(now.getTime() - checkedBefore.getTime()).toBe(
            KNOWLEDGE_LINK_UPDATE_DAYS * 24 * 60 * 60 * 1000
        );
        expect(limit).toBe(KNOWLEDGE_LINK_UPDATE_BATCH);
        expect(enqueueLinkUpdate).toHaveBeenCalledWith(
            'item-1',
            'kb-link-update-item-1-2026-12-28'
        );
        expect(enqueueLinkUpdate).toHaveBeenCalledWith(
            'item-2',
            'kb-link-update-item-2-2026-12-28'
        );
    });

    it('can update only a shared file that was read', () => {
        expect(service.canUpdate(sharedFile())).toBe(true);
        expect(service.canUpdate({ ...sharedFile(), metadata: {} })).toBe(
            false
        );
        expect(
            service.canUpdate({
                ...sharedFile(),
                status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED,
            })
        ).toBe(false);
    });

    it('restarts paused weekly updates when the owner asks for one', async () => {
        await service.request(
            sharedFile({ linkPaused: true, linkFailures: 3 })
        );

        expect(updateStatus).toHaveBeenCalledWith('item-1', {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED,
            metadata: { link: { provider: 'google_sheets' }, linkFailures: 3 },
        });
        expect(enqueueLinkUpdate).toHaveBeenCalledWith(
            'item-1',
            expect.stringMatching(/^kb-link-update-item-1-\d{12}$/)
        );
    });

    it('queues one update for a double tap', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-12-28T08:30:10Z'));
        await service.request(sharedFile());
        jest.setSystemTime(new Date('2026-12-28T08:30:40Z'));
        await service.request(sharedFile());
        jest.useRealTimers();

        const [first, second] = enqueueLinkUpdate.mock.calls.map(c => c[1]);
        expect(first).toBe('kb-link-update-item-1-202612280830');
        expect(second).toBe(first);
    });

    it('just queues a file whose updates are running', async () => {
        await service.request(sharedFile());

        expect(updateStatus).not.toHaveBeenCalled();
        expect(enqueueLinkUpdate).toHaveBeenCalledTimes(1);
    });
});
