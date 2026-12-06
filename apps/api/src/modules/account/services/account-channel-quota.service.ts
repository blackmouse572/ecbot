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

    async assertCanAdd(workspaceId: string): Promise<void> {
        const slots = await this.slots(workspaceId);
        if (!slots.hasFree()) slots.refuse();
    }

    /**
     * The plan's free channels for one connect, handed out in the order
     * asked. Without a limit nothing is counted.
     */
    async slots(workspaceId: string): Promise<AccountChannelSlots> {
        const limit =
            (await this.channelLimit?.getChannelLimit(workspaceId)) ?? null;
        const used =
            limit === null
                ? 0
                : await this.accountRepository.countChannelsByWorkspace(
                      workspaceId
                  );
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
