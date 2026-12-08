import {
    Inject,
    Injectable,
    Optional,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import { AccountChannelSlots } from '../utils/account-channel-slots.util';
import {
    CHANNEL_LIMIT,
    ChannelLimit,
} from '../interfaces/channel-limit.interface';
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

    /**
     * Channels the workspace has against its plan, for the app to stop
     * offering a connect it would refuse. Without a limit nothing is counted.
     */
    async getQuota(
        workspaceId: string
    ): Promise<{ used: number; limit: number | null }> {
        const limit =
            (await this.channelLimit?.getChannelLimit(workspaceId)) ?? null;
        if (limit === null) return { used: 0, limit };

        const used =
            await this.accountRepository.countChannelsByWorkspace(workspaceId);
        return { used, limit };
    }

    /**
     * Runs `work` with the plan's free channels for one connect. With a
     * limit, the count and every write in `work` share one transaction that
     * holds the workspace row (FOR UPDATE), so a second connect of the same
     * workspace waits, then counts what the first one saved. Without a limit
     * nothing is counted or locked.
     */
    async withSlots<T>(
        workspaceId: string,
        work: (slots: AccountChannelSlots) => Promise<T>
    ): Promise<T> {
        const limit =
            (await this.channelLimit?.getChannelLimit(workspaceId)) ?? null;
        if (limit === null) return work(this.slotsOf(workspaceId, 0, null));

        return this.accountRepository.withWorkspaceLock(
            workspaceId,
            async () => {
                const used =
                    await this.accountRepository.countChannelsByWorkspace(
                        workspaceId
                    );
                return work(this.slotsOf(workspaceId, used, limit));
            }
        );
    }

    private slotsOf(
        workspaceId: string,
        used: number,
        limit: number | null
    ): AccountChannelSlots {
        return new AccountChannelSlots(
            used,
            limit,
            externalId =>
                this.accountRepository.existsInWorkspace(
                    externalId,
                    workspaceId
                ),
            refuseChannelLimit
        );
    }
}

function refuseChannelLimit(used: number, limit: number): never {
    throw new UnprocessableEntityException({
        statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.CHANNEL_LIMIT_EXCEEDED,
        message: 'account.error.channelLimitExceeded',
        _metadata: { customProperty: { messageProperties: { limit } } },
    });
}
