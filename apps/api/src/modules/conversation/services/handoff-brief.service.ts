import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from '@app/app/ai-usage-meter.interface';
import {
    AIHandoverBriefParams,
    ChatbotAIService,
} from '@app/modules/chatbot/services/chatbot-ai.service';
import {
    CONVERSATION_MEMORY_QUEUE,
    ENUM_CONVERSATION_MEMORY_PROCESS,
} from '@app/modules/platform/constants/conversation-memory.constant';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { HANDOFF_BRIEF_MESSAGES } from '../constants/handoff-brief.constant';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
} from '../enums/message.enum';
import { IHandoffBrief } from '../interfaces/handoff-brief.interface';
import { ConversationEntity } from '../repository/entities/conversation.entity';
import { MessageEntity } from '../repository/entities/message.entity';
import { ConversationRepository } from '../repository/repositories/conversation.repository';
import { MessageRepository } from '../repository/repositories/message.repository';
import { customerHistoryText } from '../utils/message-attachment';
import { HandoffEmailService } from './handoff-email.service';

/** The handoff email waiting on the brief (sent at handover only). */
export interface IHandoffBriefEmail {
    workspaceId: string;
    reason: string;
    language?: string;
}

/**
 * The brief staff read when a customer is handed to them: what the customer
 * wants, what they gave, what the bot promised and what nobody answered
 * (apps/ai writes it). Queued at handover, where the handoff email waits for
 * it, and again on each customer message while they wait. A brief that
 * cannot be written leaves the old one; the email still goes out.
 */
@Injectable()
export class HandoffBriefService {
    private readonly logger = new Logger(HandoffBriefService.name);

    constructor(
        private readonly conversationRepository: ConversationRepository,
        private readonly messageRepository: MessageRepository,
        private readonly chatbotAIService: ChatbotAIService,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly handoffEmail: HandoffEmailService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    /**
     * Never throws: it runs next to a handover or a customer message. `key`
     * names the task (the customer message, or the handover time), so a
     * repeated enqueue of the same moment is deduped by Cloud Tasks.
     */
    async queue(
        conversationId: string,
        key: string,
        email?: IHandoffBriefEmail
    ): Promise<void> {
        try {
            await this.cloudTasksClient.enqueue(
                CONVERSATION_MEMORY_QUEUE,
                ENUM_CONVERSATION_MEMORY_PROCESS.HANDOFF_BRIEF,
                { conversationId, ...(email ? { email: true, ...email } : {}) },
                { taskName: `handoff-brief-${conversationId}-${key}` }
            );
        } catch (err: unknown) {
            this.logger.warn(
                `Handoff brief for ${conversationId} not queued: ${(err as Error).message}`
            );
            // The team must still hear about the handover.
            if (email) await this.sendEmail(conversationId, email, null);
        }
    }

    /** The queued job. Acknowledged whatever happens: no retries, one email. */
    async handle(dto: {
        conversationId: string;
        email?: boolean;
        workspaceId?: string;
        reason?: string;
        language?: string;
    }): Promise<void> {
        const brief = await this.write(dto.conversationId).catch(
            (err: unknown) => {
                this.logger.warn(
                    `Handoff brief for ${dto.conversationId} not written: ${(err as Error).message}`
                );
                return null;
            }
        );
        if (dto.email && dto.workspaceId && dto.reason) {
            await this.sendEmail(
                dto.conversationId,
                {
                    workspaceId: dto.workspaceId,
                    reason: dto.reason,
                    language: dto.language,
                },
                brief
            );
        }
    }

    private async write(conversationId: string): Promise<IHandoffBrief | null> {
        const conversation =
            await this.conversationRepository.findOneById<ConversationEntity>(
                conversationId,
                { populate: ['chatbot', 'chatbot.workspace'] } as any
            );
        // Staff already handed it back: nothing to brief.
        if (!conversation?.handoffAt) return null;
        const { chatbot } = conversation;
        const workspaceId = chatbot.workspace.id;
        const budget = (await this.meter?.check(workspaceId, chatbot)) ?? {
            allowed: true,
        };
        if (!budget.allowed) return null;

        const rows = await this.messageRepository.findNewest(
            { conversation: conversationId, deletedAt: null } as any,
            HANDOFF_BRIEF_MESSAGES
        );
        const result = await this.chatbotAIService.writeHandoverBrief({
            language: chatbot.primaryLanguage,
            reason: conversation.handoffReason ?? undefined,
            messages: rows.map(briefMessage).filter(m => m.text),
        });
        if (result.usage) {
            await this.meter
                ?.record({
                    workspaceId,
                    usage: result.usage,
                    source: ENUM_AI_USAGE_SOURCE.CONVERSATION_MEMORY,
                    chatbotId: chatbot.id,
                    model: result.model,
                    conversationId,
                })
                .catch((err: unknown) =>
                    this.logger.warn(
                        `Handoff brief usage not recorded for ${conversationId}: ${err}`
                    )
                );
        }
        if (!result.brief) return null;

        const brief: IHandoffBrief = {
            ...result.brief,
            writtenAt: new Date().toISOString(),
            untilAt: (rows.at(-1)?.dateSent ?? new Date()).toISOString(),
        };
        // Only while the handover is still open (a hand-back clears it), and
        // never over a brief read from newer messages. The handover email
        // still gets this one.
        await this.conversationRepository.saveHandoffBrief(
            conversationId,
            brief
        );
        return brief;
    }

    private async sendEmail(
        conversationId: string,
        { workspaceId, reason, language }: IHandoffBriefEmail,
        brief: IHandoffBrief | null
    ): Promise<void> {
        await this.handoffEmail.send(
            conversationId,
            workspaceId,
            reason,
            language,
            undefined,
            brief ?? undefined
        );
    }
}

function briefMessage(
    m: MessageEntity
): AIHandoverBriefParams['messages'][number] {
    if (m.direction === ENUM_MESSAGE_DIRECTION.INBOUND) {
        return { role: 'customer', text: customerHistoryText(m) };
    }
    const role =
        m.authorType === ENUM_MESSAGE_AUTHOR.OPERATOR
            ? 'staff'
            : m.authorType === ENUM_MESSAGE_AUTHOR.SYSTEM
              ? 'note'
              : 'bot';
    return { role, text: m.text ?? '' };
}
