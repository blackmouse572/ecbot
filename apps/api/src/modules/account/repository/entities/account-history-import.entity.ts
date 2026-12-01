import { Entity, Enum, ManyToOne, Property, Rel } from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { ENUM_ACCOUNT_HISTORY_IMPORT_STATUS } from '../../enums/account-history-import.enum';
import { AccountEntity } from './account.entity';

export const AccountHistoryImportTableName = 'account_history_imports';

/**
 * One channel's import of its old conversations, chosen when it was
 * connected. The row is the job's progress and cursor: each Cloud Task
 * imports the next few conversations and writes back here, so a retry or a
 * restart picks up where the last task stopped.
 */
@Entity({ tableName: AccountHistoryImportTableName })
export class AccountHistoryImportEntity extends DatabaseEntityBase {
    @ManyToOne(() => AccountEntity, { unique: true, deleteRule: 'cascade' })
    account: Rel<AccountEntity>;

    @Enum(() => ENUM_ACCOUNT_HISTORY_IMPORT_STATUS)
    status: ENUM_ACCOUNT_HISTORY_IMPORT_STATUS;

    /** How far back to import, in days. */
    @Property({ type: 'int' })
    days: number;

    /** The start of the import window: the moment the import was chosen, less `days`. */
    @Property({ type: 'timestamptz' })
    since: Date;

    /**
     * Every conversation in the window, listed once before the first chunk.
     * Lazy: thousands of ids are only read by the job, never by the channel list.
     */
    @Property({ type: 'jsonb', nullable: true, lazy: true })
    conversationIds?: string[] | null;

    /** Conversations in the window; null until they are listed. */
    @Property({ type: 'int', nullable: true })
    total?: number | null;

    /** Conversations handled so far, and the cursor into `conversationIds`. */
    @Property({ type: 'int', default: 0 })
    done: number = 0;

    @Property({ type: 'int', default: 0 })
    messages: number = 0;

    @Property({ type: 'int', default: 0 })
    newCustomers: number = 0;

    /** Failed tasks in a row; the import stops at the limit. */
    @Property({ type: 'int', default: 0 })
    failures: number = 0;

    @Property({ type: 'timestamptz', nullable: true })
    startedAt?: Date | null;

    @Property({ type: 'timestamptz', nullable: true })
    finishedAt?: Date | null;

    @Property({ type: 'varchar', length: 500, nullable: true })
    lastError?: string | null;
}
