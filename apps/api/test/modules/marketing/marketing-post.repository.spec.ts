import { ENUM_MARKETING_POST_STATUS as S } from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostRepository } from 'src/modules/marketing/repository/repositories/marketing-post.repository';

describe('MarketingPostRepository.claimPublish', () => {
    it('takes a post a task reaches a moment early, or one a dead run left PUBLISHING', async () => {
        const nativeUpdate = jest.fn(async () => 1);
        const repo = new MarketingPostRepository({ nativeUpdate } as any);
        const now = new Date('2026-12-09T13:00:00.000Z');
        await expect(repo.claimPublish('p1', now)).resolves.toBe(true);

        const [, where, set] = nativeUpdate.mock.calls[0] as any[];
        const [due, stale] = where.$or;
        expect(due.status).toBe(S.SCHEDULED);
        expect(due.scheduledAt.$lte).toEqual(
            new Date('2026-12-09T13:00:05.000Z')
        );
        expect(stale.status).toBe(S.PUBLISHING);
        expect(stale.updatedAt.$lt).toEqual(
            new Date('2026-12-09T12:50:00.000Z')
        );
        expect(set).toEqual({ status: S.PUBLISHING, updatedAt: now });
    });
});
