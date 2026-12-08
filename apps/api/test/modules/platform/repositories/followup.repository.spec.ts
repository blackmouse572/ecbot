import { ENUM_FOLLOWUP_STATUS as S } from '@app/modules/platform/constants/followup.constant';
import { FollowupRepository } from '@app/modules/platform/repository/repositories/followup.repository';

// Nhắc hẹn lists reminders that can still go out soonest first, everything
// else newest first, like a log.
describe('FollowupRepository.findAllByWorkspace order', () => {
    const orderFor = async (statuses?: S[]) => {
        const repo = new FollowupRepository({} as any);
        const find = jest.spyOn(repo as any, 'find').mockResolvedValue([]);
        jest.spyOn(repo, 'getTotal').mockResolvedValue(0 as never);

        await repo.findAllByWorkspace('ws-1', {
            statuses,
            limit: 20,
            offset: 0,
        });

        return (find.mock.calls[0][1] as { orderBy: unknown }).orderBy;
    };

    it('is soonest first when every status can still go out', async () => {
        await expect(orderFor([S.SCHEDULED, S.FAILED])).resolves.toEqual({
            scheduledAt: 'ASC',
        });
    });

    it('is newest first for sent or cancelled reminders, or no status', async () => {
        await expect(orderFor([S.COMPLETED])).resolves.toEqual({
            scheduledAt: 'DESC',
        });
        await expect(orderFor([S.SCHEDULED, S.CANCELLED])).resolves.toEqual({
            scheduledAt: 'DESC',
        });
        await expect(orderFor(undefined)).resolves.toEqual({
            scheduledAt: 'DESC',
        });
    });
});
