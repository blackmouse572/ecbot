import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager, LockMode } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { ACCOUNT_HISTORY_IMPORT_SLOT_STALE_MS } from '../../constants/account-history-import.constant';
import { ENUM_ACCOUNT_HISTORY_IMPORT_STATUS } from '../../enums/account-history-import.enum';
import { AccountHistoryImportEntity } from '../entities/account-history-import.entity';

@Injectable()
export class AccountHistoryImportRepository extends DatabaseRepository<AccountHistoryImportEntity> {
    constructor(em: EntityManager) {
        // No default populate: the audit columns are never read for imports.
        super(em, AccountHistoryImportEntity, []);
    }

    async findByAccount(
        accountId: string
    ): Promise<AccountHistoryImportEntity | null> {
        return this.findOne({ account: accountId, deletedAt: null });
    }

    /** The job's view: the row with its conversation list and its account. */
    async findForJob(id: string): Promise<AccountHistoryImportEntity | null> {
        return this.findOne(
            { id, deletedAt: null },
            {
                populate: [
                    'conversationIds',
                    'account',
                    'account.chatbot',
                    'account.chatbot.workspace',
                ],
            }
        );
    }

    async findByAccounts(
        accountIds: string[]
    ): Promise<AccountHistoryImportEntity[]> {
        if (accountIds.length === 0) return [];
        return this.find({ account: { $in: accountIds }, deletedAt: null });
    }

    /**
     * Takes the workspace's single import slot for `job`: RUNNING when no
     * other channel of the workspace is importing (running, or paused on a
     * rate limit and recently active), else QUEUED. The check and the write
     * share one transaction holding the workspace row (FOR UPDATE), so two
     * channels asking at once cannot both start. Returns whether it started.
     */
    async claimWorkspaceSlot(
        job: AccountHistoryImportEntity,
        workspaceId: string
    ): Promise<boolean> {
        const claimed = await this.em.transactional(async em => {
            await em.findOne(
                WorkspaceEntity,
                { id: workspaceId },
                { lockMode: LockMode.PESSIMISTIC_WRITE, fields: ['id'] }
            );
            const holders = await em.count(AccountHistoryImportEntity, {
                id: { $ne: job.id },
                deletedAt: null,
                status: {
                    $in: [
                        ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.RUNNING,
                        ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.PAUSED,
                    ],
                },
                updatedAt: {
                    $gt: new Date(
                        Date.now() - ACCOUNT_HISTORY_IMPORT_SLOT_STALE_MS
                    ),
                },
                account: { workspace: workspaceId, deletedAt: null },
            });
            const row = await em.findOneOrFail(AccountHistoryImportEntity, {
                id: job.id,
            });
            const free = holders === 0;
            row.status = free
                ? ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.RUNNING
                : ENUM_ACCOUNT_HISTORY_IMPORT_STATUS.QUEUED;
            if (free) row.startedAt ??= new Date();
            return { free, status: row.status, startedAt: row.startedAt };
        });

        // Mirror what the transaction stored onto the caller's copy.
        job.status = claimed.status;
        job.startedAt = claimed.startedAt;
        return claimed.free;
    }

    async flush(): Promise<void> {
        await this.em.flush();
    }
}
