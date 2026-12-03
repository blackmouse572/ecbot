import { ENUM_ACCOUNT_STATUS } from '@app/modules/account/enums/account.enum';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager } from '@mikro-orm/postgresql';

describe('AccountRepository.countByWorkspaceOwner', () => {
    it('counts connected, not revoked, channels in workspaces the user owns', async () => {
        const repo = new AccountRepository({} as unknown as EntityManager);
        const spy = jest.spyOn(repo as any, 'getTotal').mockResolvedValue(2);

        const total = await repo.countByWorkspaceOwner('user-1');

        expect(spy).toHaveBeenCalledWith({
            workspace: { owner: 'user-1', deletedAt: null },
            // Revoked or disconnected channels leave an INACTIVE row behind.
            status: { $ne: ENUM_ACCOUNT_STATUS.INACTIVE },
            deletedAt: null,
        });
        expect(total).toBe(2);
    });
});
