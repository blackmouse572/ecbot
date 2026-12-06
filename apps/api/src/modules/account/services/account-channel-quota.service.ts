import {
    Inject,
    Injectable,
    Optional,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import {
    CHANNEL_LIMIT,
    ChannelLimit,
} from '../interfaces/channel-limit.interface';
import { IAccountChannelUsage } from '../interfaces/account-channel-usage.interface';
import { AccountRepository } from '../repository/repositories/account.repository';

/**
 * Channels a workspace's plan allows. Checked only when a channel new to the
 * workspace is added, so a workspace already past its limit keeps every
 * channel it has and cannot add another.
 */
@Injectable()
export class AccountChannelQuotaService {
    constructor(
        private readonly accountRepository: AccountRepository,
        @Optional()
        @Inject(CHANNEL_LIMIT)
        private readonly channelLimit?: ChannelLimit
    ) {}

    async getUsage(workspaceId: string): Promise<IAccountChannelUsage> {
        const [used, limit] = await Promise.all([
            this.accountRepository.countChannelsByWorkspace(workspaceId),
            this.channelLimit?.getChannelLimit(workspaceId) ?? null,
        ]);
        return { used, limit: limit ?? null };
    }

    /** Channels the workspace can still add; null means unlimited. */
    async freeSlots(workspaceId: string): Promise<number | null> {
        const { used, limit } = await this.getUsage(workspaceId);
        return limit === null ? null : Math.max(limit - used, 0);
    }

    async assertCanAdd(workspaceId: string): Promise<void> {
        const { used, limit } = await this.getUsage(workspaceId);
        if (limit !== null && used >= limit) this.refuse(used, limit);
    }

    refuse(used: number, limit: number): never {
        throw new UnprocessableEntityException({
            statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.CHANNEL_LIMIT_EXCEEDED,
            message: 'account.error.channelLimitExceeded',
            _metadata: { customProperty: { messageProperties: { limit } } },
            errors: { used, limit },
        });
    }
}
