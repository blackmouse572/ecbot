import { ENUM_ACCOUNT_HISTORY_IMPORT_STATUS as STATUS } from '@app/modules/account/enums/account-history-import.enum';
import { AccountHistoryImportEntity } from '@app/modules/account/repository/entities/account-history-import.entity';
import { AccountHistoryImportRepository } from '@app/modules/account/repository/repositories/account-history-import.repository';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { ACCOUNT_HISTORY_IMPORT_SLOT_STALE_MS } from '@app/modules/account/constants/account-history-import.constant';
import { EntityManager, LockMode } from '@mikro-orm/postgresql';

// One import runs at a time per workspace: the check and the status write
// share one transaction that holds the workspace row.
describe('AccountHistoryImportRepository.claimWorkspaceSlot', () => {
    const WORKSPACE = 'ws-1';

    function setup(holders: number) {
        const row: any = {
            id: 'imp-1',
            status: STATUS.WAITING_AGENT,
            startedAt: null,
        };
        const tx = {
            findOne: jest.fn(async () => ({ id: WORKSPACE })),
            count: jest.fn(async () => holders),
            findOneOrFail: jest.fn(async () => row),
        };
        const em = {
            transactional: jest.fn(async (fn: (e: unknown) => unknown) =>
                fn(tx)
            ),
        };
        const repo = new AccountHistoryImportRepository(
            em as unknown as EntityManager
        );
        // The caller's own copy of the row, outside the transaction.
        const job: any = {
            id: 'imp-1',
            status: STATUS.WAITING_AGENT,
            startedAt: null,
        };
        return { tx, em, repo, row, job };
    }

    it('locks the workspace row inside one transaction before counting', async () => {
        const { tx, em, repo, job } = setup(0);

        await repo.claimWorkspaceSlot(job, WORKSPACE);

        expect(em.transactional).toHaveBeenCalledTimes(1);
        expect(tx.findOne).toHaveBeenCalledWith(
            WorkspaceEntity,
            { id: WORKSPACE },
            { lockMode: LockMode.PESSIMISTIC_WRITE, fields: ['id'] }
        );
        expect(tx.findOne.mock.invocationCallOrder[0]).toBeLessThan(
            tx.count.mock.invocationCallOrder[0]
        );
    });

    it('starts the import when no other channel of the workspace is importing', async () => {
        const { row, repo, job } = setup(0);

        await expect(repo.claimWorkspaceSlot(job, WORKSPACE)).resolves.toBe(
            true
        );

        expect(row.status).toBe(STATUS.RUNNING);
        expect(row.startedAt).toBeInstanceOf(Date);
        // Mirrored onto the caller's copy.
        expect(job.status).toBe(STATUS.RUNNING);
        expect(job.startedAt).toBe(row.startedAt);
    });

    it('keeps the first start time when the import resumes', async () => {
        const { row, repo, job } = setup(0);
        const first = new Date('2026-12-01T00:00:00Z');
        row.startedAt = first;

        await repo.claimWorkspaceSlot(job, WORKSPACE);

        expect(row.startedAt).toBe(first);
        expect(job.startedAt).toBe(first);
    });

    it('queues the import when another channel of the workspace holds the slot', async () => {
        const { row, repo, job } = setup(1);

        await expect(repo.claimWorkspaceSlot(job, WORKSPACE)).resolves.toBe(
            false
        );

        expect(row.status).toBe(STATUS.QUEUED);
        expect(row.startedAt).toBeNull();
        expect(job.status).toBe(STATUS.QUEUED);
    });

    it('counts only other running or paused imports of the workspace, ignoring stale ones and itself', async () => {
        const { tx, repo, job } = setup(0);
        const before = Date.now();

        await repo.claimWorkspaceSlot(job, WORKSPACE);

        const [entity, where] = tx.count.mock.calls[0] as unknown as [
            unknown,
            any,
        ];
        expect(entity).toBe(AccountHistoryImportEntity);
        expect(where.id).toEqual({ $ne: 'imp-1' });
        expect(where.deletedAt).toBeNull();
        expect(where.status).toEqual({ $in: [STATUS.RUNNING, STATUS.PAUSED] });
        expect(where.account).toEqual({
            workspace: WORKSPACE,
            deletedAt: null,
        });
        const since = where.updatedAt.$gt as Date;
        expect(before - since.getTime()).toBeGreaterThanOrEqual(
            ACCOUNT_HISTORY_IMPORT_SLOT_STALE_MS - 50
        );
        expect(before - since.getTime()).toBeLessThan(
            ACCOUNT_HISTORY_IMPORT_SLOT_STALE_MS + 5000
        );
    });
});
