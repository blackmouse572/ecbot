import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager } from '@mikro-orm/postgresql';

describe('AccountRepository channel counts for the plan limit', () => {
    const repo = new AccountRepository({} as unknown as EntityManager);

    it('counts every connected channel except hidden personal logins', async () => {
        const spy = jest.spyOn(repo as any, 'getTotal').mockResolvedValue(3);

        await expect(repo.countChannelsByWorkspace('ws-1')).resolves.toBe(3);

        // No status filter: inactive channels still take a slot.
        expect(spy).toHaveBeenCalledWith({
            workspace: 'ws-1',
            deletedAt: null,
            type: {
                $nin: [
                    ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                    ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
                ],
            },
        });
    });

    it('finds a channel already connected in the workspace, any status', async () => {
        const spy = jest.spyOn(repo as any, 'getTotal').mockResolvedValue(1);

        await expect(repo.existsInWorkspace('page-1', 'ws-1')).resolves.toBe(
            true
        );
        expect(spy).toHaveBeenCalledWith({
            externalId: 'page-1',
            workspace: 'ws-1',
            deletedAt: null,
        });
    });
});
