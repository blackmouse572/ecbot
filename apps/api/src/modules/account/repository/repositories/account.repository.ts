import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager, FilterQuery, LockMode } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import {
    ENUM_ACCOUNT_STATUS,
    ENUM_ACCOUNT_TYPE,
} from '../../enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../../enums/account.status-code.enum';
import { ACCOUNT_PERSONAL_TYPES } from '../../constants/account.constant';
import { AccountEntity } from '../entities/account.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { WorkspaceMemberEntity } from '@app/modules/workspace/repository/entities/workspace-member.entity';
import { IDatabaseCreateOptions } from '../../../../common/database/interfaces/database.interface';

// Only real relations: populating a property the entity lacks throws at
// query time (an old 'addedBy' here broke every learn run, #1007).
const WORKSPACE_LIST_POPULATE = ['workspace'];

@Injectable()
export class AccountRepository extends DatabaseRepository<AccountEntity> {
    constructor(em: EntityManager) {
        super(em, AccountEntity);
    }

    /**
     * Changes one account with its row locked for the change, so two writers
     * of `config` (channel updates arriving together, or one and a person's
     * choice) never overwrite each other. Null when there is no such account.
     */
    async updateLocked(
        find: FilterQuery<AccountEntity>,
        update: (account: AccountEntity) => void,
        actionBy?: string
    ): Promise<AccountEntity | null> {
        return this.em.fork().transactional(async em => {
            const account = await em.findOne(AccountEntity, find, {
                lockMode: LockMode.PESSIMISTIC_WRITE,
            });
            if (!account) return null;

            update(account);
            if (actionBy) account.updatedBy = actionBy;
            await em.flush();

            return account;
        });
    }

    async findByName(name: string): Promise<AccountEntity | null> {
        return this.findOne({ name });
    }

    async findBySlug(slug: string): Promise<AccountEntity | null> {
        return this.findOne({ slug });
    }

    async findByWorkspace(workspaceId: string): Promise<AccountEntity[]> {
        return this.find(
            { workspace: workspaceId },
            { populate: WORKSPACE_LIST_POPULATE }
        );
    }

    async findActiveByWorkspace(workspaceId: string): Promise<AccountEntity[]> {
        return this.find(
            { workspace: workspaceId, status: ENUM_ACCOUNT_STATUS.ACTIVE },
            { populate: WORKSPACE_LIST_POPULATE }
        );
    }

    // Accounts needing operator attention: blocked (suspended/banned/errored)
    // connections, or ones whose sends keep failing. INACTIVE is a normal
    // disconnected state, not an alert.
    async countNeedingAttentionByWorkspace(
        workspaceId: string
    ): Promise<number> {
        return this.getTotal({
            workspace: workspaceId,
            $or: [
                { status: ENUM_ACCOUNT_STATUS.BLOCKED },
                { sendFailingSince: { $ne: null } },
            ],
            deletedAt: null,
        });
    }

    /**
     * Runs `work` in one transaction holding the workspace row (FOR UPDATE):
     * two callers for the same workspace run one after the other. Repository
     * calls inside `work` join the transaction.
     */
    async withWorkspaceLock<T>(
        workspaceId: string,
        work: () => Promise<T>
    ): Promise<T> {
        return this.em.transactional(async em => {
            await em.findOne(
                WorkspaceEntity,
                { id: workspaceId },
                { lockMode: LockMode.PESSIMISTIC_WRITE, fields: ['id'] }
            );
            return work();
        });
    }

    /** Connected channels of a workspace, inactive ones included. */
    async countChannelsByWorkspace(workspaceId: string): Promise<number> {
        return this.getTotal({
            workspace: workspaceId,
            deletedAt: null,
            type: { $nin: [...ACCOUNT_PERSONAL_TYPES] },
        });
    }

    /** Whether `externalId` is already connected here (any status). */
    async existsInWorkspace(
        externalId: string,
        workspaceId: string
    ): Promise<boolean> {
        const total = await this.getTotal({
            externalId,
            workspace: workspaceId,
            deletedAt: null,
        });
        return total > 0;
    }

    /** The live accounts with these platform ids, with their workspace. */
    findLiveByExternalIds(externalIds: string[]): Promise<AccountEntity[]> {
        return this.find(
            { externalId: { $in: externalIds }, deletedAt: null },
            { populate: ['workspace'] }
        );
    }

    /**
     * Of these workspaces, the ids of the ones the user owns or is an active
     * member of, in one query.
     */
    async workspaceIdsOfUser(
        workspaces: WorkspaceEntity[],
        userId: string
    ): Promise<Set<string>> {
        const ids = new Set(
            workspaces.flatMap(w => (w.owner?.id === userId ? [w.id] : []))
        );
        const rest = workspaces.flatMap(w => (ids.has(w.id) ? [] : [w.id]));
        if (!rest.length) return ids;
        const members = await this.em.find(
            WorkspaceMemberEntity,
            {
                workspace: { $in: rest },
                user: userId,
                isActive: true,
                deletedAt: null,
            },
            { fields: ['workspace'] }
        );
        for (const member of members) ids.add(member.workspace.id);
        return ids;
    }

    /** Whether the user owns the workspace or is an active member of it. */
    async isWorkspaceUser(
        workspace: WorkspaceEntity,
        userId: string
    ): Promise<boolean> {
        if (workspace.owner?.id === userId) return true;
        const total = await this.em.count(WorkspaceMemberEntity, {
            workspace: workspace.id,
            user: userId,
            isActive: true,
            deletedAt: null,
        });
        return total > 0;
    }

    /**
     * Record a failing channel: the start time is kept if it is already
     * failing, while `lastSendErrorAt` always moves to the error just seen.
     */
    async markSendFailing(
        id: string,
        since: Date,
        lastSendError: string,
        lastSendErrorAt: Date
    ): Promise<void> {
        await this.updateRaw(
            { id },
            { sendFailingSince: since, lastSendError, lastSendErrorAt }
        );
    }

    async clearSendFailing(id: string): Promise<void> {
        await this.updateRaw(
            { id },
            {
                sendFailingSince: null,
                lastSendError: null,
                lastSendErrorAt: null,
            }
        );
    }

    /**
     * Accounts whose token expires within `thresholdMinutes`, plus those of
     * the `early` types within its longer window (for platforms that refuse
     * to refresh an already expired token).
     */
    async findExpiringSoon(
        thresholdMinutes: number = 30,
        early?: { types: ENUM_ACCOUNT_TYPE[]; minutes: number }
    ): Promise<AccountEntity[]> {
        const ahead = (minutes: number) =>
            new Date(Date.now() + minutes * 60 * 1000);
        const windows: Record<string, unknown>[] = [
            { tokenExpiresAt: { $lte: ahead(thresholdMinutes) } },
        ];
        if (early?.types.length) {
            windows.push({
                type: { $in: early.types },
                tokenExpiresAt: { $lte: ahead(early.minutes) },
            });
        }
        return this.find({
            $or: windows,
            status: { $ne: ENUM_ACCOUNT_STATUS.BLOCKED },
            deletedAt: null,
        });
    }

    /**
     * Connected channels across every workspace the user owns or is an active
     * member of. INACTIVE rows (revoked or disconnected, token cleared) do not count.
     */
    async countByWorkspaceUser(userId: string): Promise<number> {
        const memberships = await this.em.find(
            WorkspaceMemberEntity,
            { user: userId, isActive: true, deletedAt: null },
            { fields: ['workspace'] }
        );
        return this.getTotal({
            workspace: {
                $or: [
                    { owner: userId },
                    { id: { $in: memberships.map(m => m.workspace.id) } },
                ],
                deletedAt: null,
            },
            status: { $ne: ENUM_ACCOUNT_STATUS.INACTIVE },
            deletedAt: null,
        });
    }

    async findAllActive(): Promise<AccountEntity[]> {
        return this.find({
            status: ENUM_ACCOUNT_STATUS.ACTIVE,
            deletedAt: null,
        });
    }

    /**
     * Create or refresh the row for `data.externalId`.
     *
     * @param actionBy id of the acting user, recorded on the audit columns
     */
    async upsert(
        data: Partial<AccountEntity>,
        actionBy?: any,
        options?: IDatabaseCreateOptions
    ): Promise<AccountEntity> {
        if (!data.externalId) {
            throw new Error('externalId is required for account upsert');
        }

        const existing = await this.findOne({ externalId: data.externalId });

        if (!existing) {
            const created = this.em.create(AccountEntity, data, options);
            this.stamp(created, 'createdBy', actionBy);
            this.stamp(created, 'updatedBy', actionBy);
            await this.em.persistAndFlush(created);
            return created;
        }

        // Same externalId re-linking under a different workspace would move
        // the account (and its conversation history) between tenants — block
        // it instead of silently reassigning ownership.
        const incomingWorkspaceId =
            (data.workspace as { id?: string } | undefined)?.id ??
            (data.workspace as unknown as string | undefined);
        if (
            incomingWorkspaceId &&
            existing.workspace?.id &&
            existing.workspace.id !== incomingWorkspaceId
        ) {
            throw new ConflictException({
                statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.WORKSPACE_MISMATCH,
                message: 'account.error.workspaceMismatch',
            });
        }

        // Relinking an externalId revives a soft-deleted row of the same
        // workspace: the same externalId coming back means the channel is
        // live again. AccountService releases one left in another workspace
        // before it gets here.
        Object.assign(existing, data);
        existing.deletedAt = null;
        existing.deleted = false;
        this.stamp(existing, 'updatedBy', actionBy);
        this.stamp(existing, 'updatedAt', new Date());
        await this.em.persistAndFlush(existing);
        return existing;
    }

    /**
     * Write an audit column only when it exists on the target — callers hand
     * in partial rows, and a missing column must stay missing.
     */
    private stamp(
        account: AccountEntity,
        column: string,
        value: unknown
    ): void {
        if (value && column in account) {
            (account as Record<string, any>)[column] = value;
        }
    }
}
