import { Injectable, Logger } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
    CUSTOMER_ARRIVAL_BOT_NOTE_MS,
    CUSTOMER_ARRIVAL_DIRECT_MS,
    CUSTOMER_ARRIVAL_KEY_MAX,
    CUSTOMER_ARRIVAL_LABEL_MAX,
    CUSTOMER_ARRIVAL_REPEAT_MS,
} from '../constants/customer-arrival.constant';
import { CustomerArrivalReportResponseDto } from '../dtos/response/customer-arrival.report.response.dto';
import { CustomerArrivalGetResponseDto } from '../dtos/response/customer-arrival.get.response.dto';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../enums/customer-arrival.enum';
import {
    ICustomerArrivalRecord,
    ICustomerArrivalListFilter,
    ICustomerArrivalSignal,
} from '../interfaces/customer-arrival.interface';
import { CustomerArrivalEntity } from '../repository/entities/customer-arrival.entity';
import { CustomerArrivalRepository } from '../repository/repositories/customer-arrival.repository';
import { arrivalBotNote } from '../utils/customer-arrival.util';

/** Arrivals a customer's page and chat panel show. */
const CUSTOMER_ARRIVAL_LIST_MAX = 50;

/** "Khách đến từ": records where each chat came from, and reads it back. */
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

    async listForCustomer(
        workspaceId: string,
        customerId: string
    ): Promise<CustomerArrivalGetResponseDto[]> {
        const arrivals = await this.repository.findByCustomer(
            workspaceId,
            customerId,
            CUSTOMER_ARRIVAL_LIST_MAX
        );
        return this.mapList(arrivals);
    }

    async listForConversation(
        workspaceId: string,
        conversationId: string
    ): Promise<CustomerArrivalGetResponseDto[]> {
        const arrivals = await this.repository.find(
            { workspace: workspaceId, conversation: conversationId },
            { orderBy: { createdAt: 'DESC' }, limit: CUSTOMER_ARRIVAL_LIST_MAX }
        );
        return this.mapList(arrivals);
    }

    /** The Khách đến từ report for the last `days` days. */
    async report(
        workspaceId: string,
        days: number
    ): Promise<CustomerArrivalReportResponseDto> {
        const to = new Date();
        const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
        const [kinds, rows] = await Promise.all([
            this.repository.kindTotals(workspaceId, from, to),
            this.repository.report(workspaceId, from, to),
        ]);
        return plainToInstance(
            CustomerArrivalReportResponseDto,
            { from, to, kinds, rows },
            { excludeExtraneousValues: true }
        );
    }

    /**
     * The customers list's Đến từ (kinds) and Đến qua (one source) filters,
     * as a `find` fragment. Each narrows the list on its own arrival, so a
     * customer who came once by Website and once by an ad matches both.
     */
    customerListFilter(
        workspaceId: string,
        filter: ICustomerArrivalListFilter
    ): Record<string, any> {
        const conditions = [
            ...(filter.kinds?.length ? [{ kinds: filter.kinds }] : []),
            ...(filter.source ? [{ source: filter.source }] : []),
        ].map(one => ({
            id: { $in: this.repository.customerIds(workspaceId, one) },
        }));
        return conditions.length ? { $and: conditions } : {};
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

    mapList(
        arrivals: CustomerArrivalEntity[]
    ): CustomerArrivalGetResponseDto[] {
        return plainToInstance(
            CustomerArrivalGetResponseDto,
            arrivals.map(a => ({
                id: a.id,
                kind: a.kind,
                key: a.key,
                label: a.label ?? null,
                detail: a.detail ?? {},
                conversationId: a.conversation.id,
                accountId: a.account.id,
                messageId: a.messageId ?? null,
                createdAt: a.createdAt,
            })),
            { excludeExtraneousValues: true }
        );
    }
}
