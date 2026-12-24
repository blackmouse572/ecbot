import { Injectable, Logger } from '@nestjs/common';
import {
    CUSTOMER_ARRIVAL_BOT_NOTE_MS,
    CUSTOMER_ARRIVAL_DIRECT_MS,
    CUSTOMER_ARRIVAL_KEY_MAX,
    CUSTOMER_ARRIVAL_LABEL_MAX,
    CUSTOMER_ARRIVAL_REPEAT_MS,
} from '../constants/customer-arrival.constant';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../enums/customer-arrival.enum';
import {
    ICustomerArrivalRecord,
    ICustomerArrivalSignal,
} from '../interfaces/customer-arrival.interface';
import { CustomerArrivalEntity } from '../repository/entities/customer-arrival.entity';
import { CustomerArrivalRepository } from '../repository/repositories/customer-arrival.repository';
import { arrivalBotNote } from '../utils/customer-arrival.util';

/** "Khách đến từ": records where each chat came from. */
@Injectable()
export class CustomerArrivalService {
    private readonly logger = new Logger(CustomerArrivalService.name);

    constructor(private readonly repository: CustomerArrivalRepository) {}

    /**
     * Records one arrival: the signal the message carried, or Nhắn thẳng for
     * a new chat with none. The same source in the same chat within a day is
     * one arrival. Never throws: a failure must not cost the customer a reply.
     */
    async record(
        input: ICustomerArrivalRecord
    ): Promise<CustomerArrivalEntity | null> {
        try {
            const signal = input.signal ?? (await this.direct(input));
            if (!signal) return null;
            const key = signal.key.slice(0, CUSTOMER_ARRIVAL_KEY_MAX);
            const repeated = await this.repository.exists({
                conversation: input.conversationId,
                kind: signal.kind,
                key,
                createdAt: {
                    $gte: new Date(Date.now() - CUSTOMER_ARRIVAL_REPEAT_MS),
                },
            });
            if (repeated) return null;

            const { label, detail } = await this.described(
                input.workspaceId,
                signal
            );
            return await this.repository.create({
                workspace: input.workspaceId as never,
                conversation: input.conversationId as never,
                account: input.accountId as never,
                kind: signal.kind,
                key,
                label: label?.slice(0, CUSTOMER_ARRIVAL_LABEL_MAX) || null,
                detail: detail ?? {},
                messageId: input.messageId ?? null,
            });
        } catch (err: unknown) {
            this.logger.warn(
                `Arrival not recorded for ${input.conversationId}: ${(err as Error)?.message}`
            );
            return null;
        }
    }

    /** Nhắn thẳng (or the caller's fallback), only for a chat that just
     *  started with no arrival. */
    private async direct(
        input: ICustomerArrivalRecord
    ): Promise<ICustomerArrivalSignal | undefined> {
        const age = Date.now() - input.conversationCreatedAt.getTime();
        if (age > CUSTOMER_ARRIVAL_DIRECT_MS) return undefined;
        const started = await this.repository.exists({
            conversation: input.conversationId,
        });
        if (started) return undefined;
        return (
            input.fallback ?? {
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.DIRECT,
                key: input.accountId,
            }
        );
    }

    /** A post reply is labelled with the Bài đăng post it sits under. */
    private async described(
        workspaceId: string,
        signal: ICustomerArrivalSignal
    ): Promise<Pick<ICustomerArrivalSignal, 'label' | 'detail'>> {
        if (signal.kind !== ENUM_CUSTOMER_ARRIVAL_KIND.POST) return signal;
        const post = await this.repository.postText(workspaceId, signal.key);
        if (!post) return signal;
        return {
            label: post.text,
            detail: {
                ...signal.detail,
                ...(post.permalink && { url: post.permalink }),
            },
        };
    }

    /** What the bot is told about how the customer reached this chat: the
     *  newest arrival with a signal from the last day. Empty when none. */
    async botNote(conversationId: string): Promise<string> {
        const [latest] = await this.repository.find(
            {
                conversation: conversationId,
                kind: { $ne: ENUM_CUSTOMER_ARRIVAL_KIND.DIRECT },
                createdAt: {
                    $gte: new Date(Date.now() - CUSTOMER_ARRIVAL_BOT_NOTE_MS),
                },
            },
            { orderBy: { createdAt: 'DESC' }, limit: 1 }
        );
        return latest ? arrivalBotNote(latest) : '';
    }
}
