import { ENUM_ACCOUNT_STATUS } from '@app/modules/account/enums/account.enum';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { WorkspaceMemberEntity } from '@app/modules/workspace/repository/entities/workspace-member.entity';
import { EntityManager } from '@mikro-orm/postgresql';

describe('AccountRepository.countByWorkspaceUser', () => {
    it('counts connected channels in workspaces the user owns or belongs to', async () => {
        const find = jest
            .fn()
            .mockResolvedValue([
                { workspace: { id: 'ws-1' } },
                { workspace: { id: 'ws-2' } },
            ]);
        const repo = new AccountRepository({
            find,
        } as unknown as EntityManager);
        const spy = jest.spyOn(repo as any, 'getTotal').mockResolvedValue(2);

        const total = await repo.countByWorkspaceUser('user-1');

        expect(find).toHaveBeenCalledWith(
            WorkspaceMemberEntity,
            { user: 'user-1', isActive: true, deletedAt: null },
            { fields: ['workspace'] }
        );
        expect(spy).toHaveBeenCalledWith({
            workspace: {
                $or: [{ owner: 'user-1' }, { id: { $in: ['ws-1', 'ws-2'] } }],
                deletedAt: null,
            },
            // Revoked or disconnected channels leave an INACTIVE row behind.
            status: { $ne: ENUM_ACCOUNT_STATUS.INACTIVE },
            deletedAt: null,
        });
        expect(total).toBe(2);
    });
});
