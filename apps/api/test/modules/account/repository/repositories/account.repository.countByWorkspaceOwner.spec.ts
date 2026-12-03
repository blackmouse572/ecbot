import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager } from '@mikro-orm/postgresql';

describe('AccountRepository.countByWorkspaceOwner', () => {
    it('counts live channels in workspaces the user owns', async () => {
        const repo = new AccountRepository({} as unknown as EntityManager);
        const spy = jest.spyOn(repo as any, 'getTotal').mockResolvedValue(2);

        const total = await repo.countByWorkspaceOwner('user-1');

        expect(spy).toHaveBeenCalledWith({
            workspace: { owner: 'user-1', deletedAt: null },
            deletedAt: null,
        });
        expect(total).toBe(2);
    });
});
