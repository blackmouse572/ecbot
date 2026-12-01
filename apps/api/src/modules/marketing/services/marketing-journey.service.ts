import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { ConversationService } from '@app/modules/conversation/services/conversation.service';
import { ENUM_CUSTOMER_TAG_EVENT_ACTOR } from '@app/modules/customer/enums/customer-tag.enum';
import { CustomerTagAssignmentService } from '@app/modules/customer/services/customer-tag-assignment.service';
import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import { FeatureFlagService } from '@app/modules/feature-flag/services/feature-flag.service';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import {
    MARKETING_HANDOFF_REASON,
    MARKETING_JOURNEY_BATCH,
    MARKETING_STEPS_MAX,
} from '../constants/marketing-journey.constant';
import {
    ENUM_MARKETING_JOURNEY_STOP as STOP,
    ENUM_MARKETING_STEP_TYPE as T,
} from '../enums/marketing-journey.enum';
import {
    ENUM_MARKETING_SEND_MODE,
    ENUM_MARKETING_SKIP_REASON,
} from '../enums/marketing-send.enum';
import { IMarketingStep } from '../interfaces/marketing-step.interface';
import { MarketingJourneyEntity } from '../repository/entities/marketing-journey.entity';
import { MarketingSendEntity } from '../repository/entities/marketing-send.entity';
import { MarketingJourneyRepository } from '../repository/repositories/marketing-journey.repository';
import { MarketingMessageRepository } from '../repository/repositories/marketing-message.repository';
import { marketingSendAt } from '../utils/marketing-send-time.util';
import { marketingPages } from '../utils/marketing-route.util';
import {
    marketingBranchPath,
    marketingNextPath,
    marketingStepAt,
} from '../utils/marketing-step.util';
import { MarketingSendService } from './marketing-send.service';
import { MarketingSettingsService } from './marketing-settings.service';

const HOUR = 3_600_000;

/** A SEND step due in this run, sent with the others for its message. */
interface IDueSend {
    send: MarketingSendEntity;
    message: number;
    recipients: { customerId: string; journeyId: string }[];
}

/**
 * Takes each customer through a Tạo tuỳ chỉnh send's steps (#506): waits,
 * sends, branches on a reply, tags and hands over, and stops them early on
 * "dừng", an order or a reply when the send says so.
 */
@Injectable()
export class MarketingJourneyService {
    private readonly logger = new Logger(MarketingJourneyService.name);

    constructor(
        private readonly journeyRepository: MarketingJourneyRepository,
        private readonly marketingMessageRepository: MarketingMessageRepository,
        private readonly sendService: MarketingSendService,
        private readonly settingsService: MarketingSettingsService,
        private readonly conversationRepository: ConversationRepository,
        private readonly featureFlagService: FeatureFlagService,
        private readonly configService: ConfigService,
        private readonly moduleRef: ModuleRef
    ) {}

    /** Runs every customer whose step is due, then sends what they reached. */
    async runDue(now: Date = new Date()): Promise<void> {
        const journeys = await this.journeyRepository.claimDue(
            now,
            MARKETING_JOURNEY_BATCH
        );
        const sends = new Map<string, IDueSend>();
        const flags = new Map<string, Promise<boolean>>();
        for (const journey of journeys) {
            const workspaceId = journey.send.workspace.id;
            if (!flags.has(workspaceId)) {
                flags.set(
                    workspaceId,
                    this.featureFlagService.isEnabled(
                        ENUM_FEATURE_FLAG.MARKETING,
                        workspaceId
                    )
                );
            }
            try {
                // Tiếp thị off: the customer waits where they are.
                if (!(await flags.get(workspaceId))) {
                    await this.journeyRepository.moveTo(
                        journey.id,
                        journey.path,
                        new Date(now.getTime() + HOUR)
                    );
                    continue;
                }
                const message = await this.advance(journey, now);
                if (message === null) continue;
                const key = `${journey.send.id}:${message}`;
                const due = sends.get(key) ?? {
                    send: journey.send,
                    message,
                    recipients: [],
                };
                due.recipients.push({
                    customerId: journey.customer.id,
                    journeyId: journey.id,
                });
                sends.set(key, due);
            } catch (error: unknown) {
                // Due again once the claim's lease ends.
                this.logger.warn(
                    `marketing journey ${journey.id} failed: ${error instanceof Error ? error.message : String(error)}`
                );
            }
        }
        for (const due of sends.values()) {
            await this.dispatch(due, now);
        }
    }

    /**
     * Sends one message to the customers due it. A customer it could not
     * go to (no free channel, today's offer taken) leaves the steps, so no
     * later message follows one they never got.
     */
    private async dispatch(due: IDueSend, now: Date): Promise<void> {
        try {
            const queued = await this.sendService.dispatch(
                due.send,
                due.recipients,
                due.message,
                now
            );
            for (const { customerId, journeyId } of due.recipients) {
                if (!queued.has(customerId)) {
                    await this.journeyRepository.end(journeyId, STOP.NOT_SENT);
                }
            }
        } catch (error: unknown) {
            // Those customers already moved past this message: they miss it,
            // and the undelivered check ends their steps on the next step.
            this.logger.warn(
                `marketing journey send ${due.send.id}:${due.message} failed: ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    /**
     * Runs the customer's steps up to a wait or a send, and saves where they
     * are. Returns the message to send them now, or null.
     */
    private async advance(
        journey: MarketingJourneyEntity,
        now: Date
    ): Promise<number | null> {
        const { send, customer } = journey;
        const steps: IMarketingStep[] = send.steps ?? [];
        if (send.mode === ENUM_MARKETING_SEND_MODE.AUTO && !send.active) {
            await this.journeyRepository.end(journey.id, STOP.TURNED_OFF);
            return null;
        }
        let path: number[] | null = journey.path;
        // A branch holds no branch, so the steps end well within this.
        for (let i = 0; i <= MARKETING_STEPS_MAX; i++) {
            const step = path && marketingStepAt(steps, path);
            if (!path || !step) {
                await this.journeyRepository.end(journey.id);
                return null;
            }
            const stop = await this.stopReason(journey, step, now);
            if (stop) {
                await this.journeyRepository.end(journey.id, stop);
                return null;
            }
            switch (step.type) {
                case T.WAIT: {
                    const next = marketingNextPath(steps, path);
                    if (!next) {
                        await this.journeyRepository.end(journey.id);
                    } else {
                        await this.journeyRepository.moveTo(
                            journey.id,
                            next,
                            new Date(now.getTime() + step.hours * HOUR)
                        );
                    }
                    return null;
                }
                case T.SEND: {
                    const rules = await this.settingsService.rules(
                        send.workspace.id
                    );
                    const opensAt = marketingSendAt(
                        now,
                        this.configService.get<string>('app.timezone'),
                        rules.sendFrom,
                        rules.sendTo
                    );
                    // Outside the shop's send hours: sent when they open.
                    if (opensAt.getTime() !== now.getTime()) {
                        await this.journeyRepository.moveTo(
                            journey.id,
                            path,
                            opensAt
                        );
                        return null;
                    }
                    // The next step runs on a later run, after this send.
                    const next = marketingNextPath(steps, path);
                    if (!next) await this.journeyRepository.end(journey.id);
                    else
                        await this.journeyRepository.moveTo(
                            journey.id,
                            next,
                            now
                        );
                    return step.message;
                }
                case T.IF_REPLIED:
                    path = marketingBranchPath(
                        steps,
                        path,
                        await this.journeyRepository.replied(journey.id)
                    );
                    continue;
                case T.TAG:
                    await this.tag(send.workspace.id, customer.id, step.tagId);
                    path = marketingNextPath(steps, path);
                    continue;
                case T.HANDOVER:
                    await this.handOver(
                        send.workspace.id,
                        customer.id,
                        marketingPages(send.audience)
                    );
                    path = marketingNextPath(steps, path);
                    continue;
            }
        }
        await this.journeyRepository.end(journey.id);
        return null;
    }

    /** Why the customer leaves the steps before `step`, if they do. */
    private async stopReason(
        journey: MarketingJourneyEntity,
        step: IMarketingStep,
        now: Date
    ): Promise<STOP | null> {
        const { send, customer } = journey;
        // A pause or a Khó chịu flag stops the message at delivery; the steps
        // themselves end only on the stop keyword.
        const blocked = await this.marketingMessageRepository.blockReason(
            customer.id,
            now
        );
        if (blocked === ENUM_MARKETING_SKIP_REASON.OPTED_OUT) {
            return STOP.OPTED_OUT;
        }
        // A message these steps sent was skipped or failed on its way out.
        if (await this.journeyRepository.undelivered(journey.id)) {
            return STOP.NOT_SENT;
        }
        if (
            send.stopOnOrder &&
            (await this.journeyRepository.orderedSince(
                customer.id,
                journey.startedAt
            ))
        ) {
            return STOP.ORDERED;
        }
        // A branch on the reply decides for itself.
        if (
            send.stopOnReply &&
            step.type !== T.IF_REPLIED &&
            (await this.journeyRepository.replied(journey.id))
        ) {
            return STOP.REPLIED;
        }
        return null;
    }

    /** A tag the shop deleted since is left out; the steps go on. */
    private async tag(
        workspaceId: string,
        customerId: string,
        tagId: string
    ): Promise<void> {
        try {
            await this.moduleRef
                .get(CustomerTagAssignmentService, { strict: false })
                .apply(customerId, tagId, workspaceId, {
                    actor: ENUM_CUSTOMER_TAG_EVENT_ACTOR.BOT,
                });
        } catch (error: unknown) {
            this.logger.warn(
                `marketing tag ${tagId} on ${customerId} not applied: ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    /**
     * Hands the conversation the customer wrote in last to staff, on the
     * send's pages when it keeps to some.
     */
    private async handOver(
        workspaceId: string,
        customerId: string,
        accountIds?: string[]
    ): Promise<void> {
        const [last] = (
            await this.conversationRepository.lastInboundByCustomerChannel(
                [customerId],
                workspaceId,
                accountIds
            )
        ).sort((a, b) => b.lastInboundAt.getTime() - a.lastInboundAt.getTime());

        const conversation =
            last &&
            (await this.conversationRepository.findOneById<ConversationEntity>(
                last.conversationId,
                { populate: ['chatbot'] }
            ));
        if (!conversation) return;
        // The notification and email speak the shop's language.
        await this.moduleRef
            .get(ConversationService, { strict: false })
            .triggerHandoff(
                conversation,
                workspaceId,
                MARKETING_HANDOFF_REASON,
                conversation.chatbot?.primaryLanguage
            );
    }
}
