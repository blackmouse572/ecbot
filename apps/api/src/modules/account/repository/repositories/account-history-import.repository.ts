import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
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

    async flush(): Promise<void> {
        await this.em.flush();
    }
}
