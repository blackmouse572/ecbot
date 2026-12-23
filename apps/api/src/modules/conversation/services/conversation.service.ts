import { HandoffEmailService } from './handoff-email.service';
import { HandoffBriefService } from './handoff-brief.service';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { ENUM_POLICY_SUBJECT } from '@app/modules/policy/enums/policy.enum';
import {
    IDatabaseFindAllOptions,
    IDatabaseFindOneOptions,
} from '@app/common/database/interfaces/database.interface';
import { ChatbotAIService } from '@app/modules/chatbot/services/chatbot-ai.service';
import { ENUM_CUSTOMER_TAG_EVENT_ACTOR } from '@app/modules/customer/enums/customer-tag.enum';
import { CustomerTagAssignmentService } from '@app/modules/customer/services/customer-tag-assignment.service';
import { CustomerTagClassifierService } from '@app/modules/customer/services/customer-tag-classifier.service';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { PlatformAdapterRegistry } from '@app/modules/platform/services/platform-adapter.registry';
import { ConversationMemoryService } from '@app/modules/platform/services/conversation-memory.service';
import { WorkspaceMemberEntity } from '@app/modules/workspace/repository/entities/workspace-member.entity';
import { WorkspaceMemberRepository } from '@app/modules/workspace/repository/repositories/workspace-member.repository';
import { plainText } from '@app/common/utils/text.util';
import { wrap } from '@mikro-orm/core';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { ENUM_CONVERSATION_STATUS } from '../enums/conversation.enum';
import {
    IConversationFindOrCreate,
    IConversationService,
    IHandoffKeywordMatch,
} from '../interfaces/conversation.service.interface';
import { IConversationWaitingCounts } from '../interfaces/conversation.interface';
import { ConversationGetResponseDto } from '../dtos/response/conversation.get.response.dto';
import { ConversationEntity } from '../repository/entities/conversation.entity';
import { ConversationRepository } from '../repository/repositories/conversation.repository';
import { canSeeConversations } from '../utils/conversation-readers.util';
import { ConversationReadRepository } from '../repository/repositories/conversation-read.repository';
import { MessageRepository } from '../repository/repositories/message.repository';
import {
    HAND_BACK_PICKUP_WAIT_MS,
    HAND_BACK_RECENT_MESSAGES,
    STAFF_HANDLED_NOTE,
} from '../constants/message.constant';
import {
    HAND_BACK_PICKUP,
    HandBackPickup,
} from '../interfaces/hand-back-pickup.interface';
import { MessageEntity } from '../repository/entities/message.entity';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
    ENUM_MESSAGE_STATUS,
} from '../enums/message.enum';

const DEFAULT_HANDOFF_KEYWORDS = [
    'human',
    'agent',
    'operator',
    'person',
    'support',
    'speak to',
    'talk to',
    'connect me',
    'real person',
    'customer service',
    'help me',
    'escalate',
    // Vietnamese equivalents
    'người thật',
    'nhân viên',
    'tư vấn viên',
    'hỗ trợ',
    'chuyển',
];

@Injectable()
export class ConversationService implements IConversationService {
    private readonly logger = new Logger(ConversationService.name);

    constructor(
        private readonly conversationRepository: ConversationRepository,
        private readonly workspaceMemberRepository: WorkspaceMemberRepository,
        private readonly notificationService: NotificationService,
        private readonly chatbotAIService: ChatbotAIService,
        private readonly conversationReadRepository: ConversationReadRepository,
        private readonly customerTagClassifierService: CustomerTagClassifierService,
        private readonly moduleRef: ModuleRef,
        private readonly messageRepository: MessageRepository,
        private readonly activityService: ActivityService
    ) {}

    private get handoffEmail(): HandoffEmailService | undefined {
        return this.moduleRef.get(HandoffEmailService, { strict: false });
    }

    private get briefs(): HandoffBriefService | undefined {
        return this.moduleRef.get(HandoffBriefService, { strict: false });
    }

    /** Lives in the platform module, which imports this one. */
    private get memory(): ConversationMemoryService | undefined {
        return this.moduleRef.get(ConversationMemoryService, {
            strict: false,
        });
    }

    private get platformRegistry(): PlatformAdapterRegistry {
        return this.moduleRef.get(PlatformAdapterRegistry, { strict: false });
    }

    /**
     * Whether staff can react on the account's platform, and take a reaction
     * back. Both false when the account relation isn't populated or the
     * platform can't be resolved (e.g. unsupported/unregistered adapter).
     */
    private resolveReactions(conversation: ConversationEntity): {
        canReact: boolean;
        canUnreact: boolean;
    } {
        const none = { canReact: false, canUnreact: false };
        const account = conversation.account as AccountEntity | undefined;
        if (!account || !wrap(account).isInitialized()) return none;

        try {
            const { reactions } = this.platformRegistry.get(
                account.type
            ).capabilities;
            return {
                canReact: reactions.outbound,
                canUnreact: reactions.outbound && reactions.unreact !== false,
            };
        } catch {
            return none;
        }
    }

    /** Whether an operator reply can quote a message on this channel. */
    private resolveCanReplyTo(conversation: ConversationEntity): boolean {
        const account = conversation.account as AccountEntity | undefined;
        if (!account || !wrap(account).isInitialized()) return false;
        try {
            return !!this.platformRegistry.get(account.type).capabilities
                .replyTo;
        } catch {
            return false;
        }
    }

    /** What the inbox may attach for this conversation's channel; none when
     *  the account or its adapter cannot be resolved. */
    private resolveUploads(
        conversation: ConversationEntity
    ): ConversationGetResponseDto['uploads'] {
        const account = conversation.account as AccountEntity | undefined;
        if (!account || !wrap(account).isInitialized()) return undefined;
        try {
            return this.platformRegistry.get(account.type).capabilities.uploads;
        } catch {
            return undefined;
        }
    }

    /** The conversation a sender has on this chatbot and account, if any. */
    async findBySender(
        chatbotId: string,
        accountId: string,
        senderId: string
    ): Promise<ConversationEntity | null> {
        return this.conversationRepository.findByChatbotAccountSender(
            chatbotId,
            accountId,
            senderId
        );
    }

    /** Records a delivery or read receipt from the customer's platform. */
    async recordCustomerReceipt(
        conversationId: string,
        kind: 'delivery' | 'read',
        receipt: { at?: Date | string; externalMessageIds?: string[] }
    ): Promise<void> {
        // The event may have crossed a JSON hop, so the time can be a string.
        const at = receipt.at ? new Date(receipt.at) : undefined;
        await this.conversationRepository.advanceCustomerReceipt(
            conversationId,
            kind,
            at && !Number.isNaN(at.getTime()) ? at : undefined,
            receipt.externalMessageIds
        );
    }

    async findOrCreate(
        params: IConversationFindOrCreate
    ): Promise<ConversationEntity> {
        const { chatbotId, accountId, senderId, contactPointId } = params;
        const lastMessageAt = params.lastMessageAt ?? new Date();

        let conversation =
            await this.conversationRepository.findByChatbotAccountSender(
                chatbotId,
                accountId,
                senderId
            );

        if (!conversation) {
            conversation = await this.conversationRepository.create({
                chatbot: { id: chatbotId } as any,
                account: { id: accountId } as any,
                senderId,
                status: ENUM_CONVERSATION_STATUS.OPEN,
                botEnabled: true,
                fallbackCount: 0,
                lastMessageAt,
                ...(contactPointId
                    ? { contactPoint: { id: contactPointId } as any }
                    : {}),
            });
            this.logger.debug(
                `Created new conversation for sender ${senderId} on account ${accountId}`
            );
        } else if (contactPointId && !conversation.contactPoint) {
            // Existing conversation without contactPoint — attach it now.
            await this.conversationRepository.updateEntity(
                { id: conversation.id },
                { contactPoint: { id: contactPointId } as any } as any
            );
            conversation.contactPoint = { id: contactPointId } as any;
        }

        return conversation;
    }

    async findOneById(
        id: string,
        options?: IDatabaseFindOneOptions
    ): Promise<ConversationEntity | null> {
        return this.conversationRepository.findOneById(id, options);
    }

    async findOneByIdInWorkspace(
        id: string,
        workspaceId: string,
        options?: IDatabaseFindOneOptions
    ): Promise<ConversationEntity | null> {
        return this.conversationRepository.findOneByIdInWorkspace(
            id,
            workspaceId,
            options
        );
    }

    async findByWorkspace(
        workspaceId: string,
        find?: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<ConversationEntity[]> {
        return this.conversationRepository.findByWorkspace(
            workspaceId,
            find,
            options
        );
    }

    async countByWorkspace(
        workspaceId: string,
        find?: Record<string, any>
    ): Promise<number> {
        return this.conversationRepository.countByWorkspace(workspaceId, find);
    }

    async countWaiting(
        workspaceId: string
    ): Promise<IConversationWaitingCounts> {
        const rows =
            await this.conversationRepository.countWaitingByChannel(
                workspaceId
            );
        const sum = (key: 'accountId' | 'chatbotId') => {
            const totals = new Map<string, number>();
            for (const row of rows) {
                totals.set(row[key], (totals.get(row[key]) ?? 0) + row.count);
            }
            // By id, so the arrays keep one order whatever order the rows
            // come back in.
            return Array.from(totals, ([id, waiting]) => ({
                id,
                waiting,
            })).sort((a, b) => a.id.localeCompare(b.id));
        };
        return {
            waiting: rows.reduce((total, row) => total + row.count, 0),
            accounts: sum('accountId'),
            chatbots: sum('chatbotId'),
        };
    }

    async updateStatus(
        conversationId: string,
        status: ENUM_CONVERSATION_STATUS,
        reason?: string
    ): Promise<ConversationEntity> {
        const conversation =
            await this.conversationRepository.findOneById(conversationId);

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        // Lifecycle transitions. Both resolve and reopen reset to a clean slate:
        // the bot is turned back on and any handoff state is cleared.
        const updateData: Partial<ConversationEntity> = {
            status,
            botEnabled: true,
            handoffAt: null,
            handoffReason: null,
            handoffBrief: null,
            fallbackCount: 0,
        };

        if (status === ENUM_CONVERSATION_STATUS.RESOLVED) {
            updateData.resolvedAt = new Date();
        } else if (status === ENUM_CONVERSATION_STATUS.OPEN) {
            updateData.resolvedAt = null;
        }

        // Wipe the LangGraph thread so the next episode starts without prior context bleeding in
        this.chatbotAIService
            .deleteSession(conversationId)
            .catch(err =>
                this.logger.error(
                    `Failed to delete AI session for conversation ${conversationId}: ${err.message}`
                )
            );

        const updated = await this.conversationRepository.updateEntity(
            { id: conversationId },
            updateData
        );

        if (!updated) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        // End-of-conversation analytical tag + summary refresh (#170). Fire
        // immediately on resolve so operators see updated tags right away.
        if (status === ENUM_CONVERSATION_STATUS.RESOLVED) {
            await this.handBack(conversationId);
            this.customerTagClassifierService
                .scheduleOnResolved(conversationId)
                .catch(err =>
                    this.logger.warn(
                        `scheduleOnResolved failed for ${conversationId}: ${err.message}`
                    )
                );
        }

        return updated;
    }

    /** A new customer message reopens a resolved conversation for the bot,
     *  on platform channels and the widget. updateStatus also clears the AI thread, so the next
     *  turn rebuilds history from the DB, staff replies included. */
    async reopenIfResolved(conversation: ConversationEntity): Promise<void> {
        if (conversation.status !== ENUM_CONVERSATION_STATUS.RESOLVED) return;
        const updated = await this.updateStatus(
            conversation.id,
            ENUM_CONVERSATION_STATUS.OPEN
        );
        // Callers keep using their copy, so mirror every lifecycle field.
        Object.assign(conversation, {
            status: updated.status,
            botEnabled: updated.botEnabled,
            handoffAt: updated.handoffAt,
            handoffReason: updated.handoffReason,
            fallbackCount: updated.fallbackCount,
            resolvedAt: updated.resolvedAt,
        });
    }

    async setBotEnabled(
        conversationId: string,
        botEnabled: boolean,
        reason?: string
    ): Promise<ConversationEntity> {
        const conversation =
            await this.conversationRepository.findOneById(conversationId);

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        // Read before the update: the ORM changes the loaded entity in place.
        const handsBack = botEnabled && !conversation.botEnabled;
        const updateData: Partial<ConversationEntity> = { botEnabled };

        if (botEnabled) {
            // Re-enabling the bot — clear handoff state, resume with existing context
            updateData.handoffAt = null;
            updateData.handoffReason = null;
            updateData.handoffBrief = null;
            updateData.fallbackCount = 0;

            // Reseed-on-resume (#140): an operator manually returning a
            // handed-off conversation to the bot is a handoff->bot resume
            // point. Wipe the LangGraph thread so the next episode rebuilds
            // full history from the DB — including any OPERATOR messages
            // sent during handoff, which never entered the agent's memory.
            //
            // Only on a genuine false->true transition: a redundant
            // {botEnabled:true} on an already-enabled conversation must NOT
            // wipe the bot's active session mid-conversation.
            if (!conversation.botEnabled) {
                this.chatbotAIService
                    .deleteSession(conversationId)
                    .catch(err =>
                        this.logger.error(
                            `Failed to delete AI session for conversation ${conversationId}: ${err.message}`
                        )
                    );
            }
        } else if (reason) {
            // Manual takeover — store the reason for context, but no alarm/handoffAt
            updateData.handoffReason = reason;
        }

        const updated = await this.conversationRepository.updateEntity(
            { id: conversationId },
            updateData
        );

        if (!updated) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        if (handsBack) {
            await this.handBack(conversationId, true);
        }

        return updated;
    }

    /** Staff hand the conversation back to the bot (resolve, or switch the
     *  bot on). `pickUp`: the bot answers what the customer sent after the
     *  last reply (switching it on, not resolving: a resolve closes it). */
    private async handBack(
        conversationId: string,
        pickUp = false
    ): Promise<void> {
        const unanswered = await this.leaveStaffHandledNote(
            conversationId,
            pickUp
        );
        if (unanswered.length) {
            // Queued while staff wait for the switch (Cloud Run may throttle
            // work left after the response), but never held past a few
            // seconds: a slow edge finishes in the background.
            const pickedUp = Promise.resolve()
                .then(() =>
                    this.moduleRef
                        .get<HandBackPickup>(HAND_BACK_PICKUP, {
                            strict: false,
                        })
                        .pickUpUnanswered(conversationId, unanswered)
                )
                // Queueing the reply failing must not fail the bot switch.
                .catch((err: unknown) =>
                    this.logger.warn(
                        `Unanswered messages not picked up on hand-back for ${conversationId}: ${(err as Error).message}`
                    )
                );
            let timer: NodeJS.Timeout | undefined;
            await Promise.race([
                pickedUp,
                new Promise<void>(resolve => {
                    timer = setTimeout(resolve, HAND_BACK_PICKUP_WAIT_MS);
                }),
            ]);
            clearTimeout(timer);
        }
        // Fold in what staff said with the bot off before its next reply, so
        // that reply sees it instead of a window capped short of it.
        this.memory
            ?.catchUp(conversationId)
            .catch((err: unknown) =>
                this.logger.warn(
                    `Conversation summary not queued on hand-back for ${conversationId}: ${(err as Error).message}`
                )
            );
        // A tag write failing must not fail the resolve or bot switch.
        await this.clearHandoffTags(conversationId).catch((err: unknown) =>
            this.logger.warn(
                `Handoff tags for ${conversationId} not cleared: ${(err as Error).message}`
            )
        );
    }

    /** The handoff tags (Needs staff, New order, ...) mark an open handoff:
     *  left on the customer, they told the bot every new request was already
     *  with staff, so it stopped handing over. Other tags stay. Tags belong
     *  to the customer, so they stay while another of their conversations
     *  still waits for staff. */
    private async clearHandoffTags(conversationId: string): Promise<void> {
        const conversation = await this.conversationRepository.findOneById(
            conversationId,
            { populate: ['contactPoint', 'contactPoint.customer'] } as any
        );
        const customerId = conversation?.contactPoint?.customer?.id;
        if (!customerId) return;

        const othersWaiting = await this.conversationRepository.getTotal({
            id: { $ne: conversationId },
            contactPoint: { customer: customerId },
            handoffAt: { $ne: null },
            deletedAt: null,
        });
        if (othersWaiting > 0) return;

        const tags = this.moduleRef.get(CustomerTagAssignmentService, {
            strict: false,
        });
        const assignments = await tags.listByCustomer(customerId);
        // One failed removal must not keep the other handoff tags.
        const results = await Promise.allSettled(
            assignments
                .filter(({ tag }) => tag?.triggersHandoff)
                .map(({ tag }) =>
                    tags.remove(customerId, tag.id, undefined, {
                        actor: ENUM_CUSTOMER_TAG_EVENT_ACTOR.OPERATOR,
                        conversationId,
                    })
                )
        );
        for (const r of results) {
            if (r.status === 'rejected') {
                this.logger.warn(
                    `Handoff tag for ${conversationId} not cleared: ${(r.reason as Error).message}`
                );
            }
        }
    }

    /** Mark the point in the bot's history so it does not hand over again
     *  what staff already took care of. With `pickUp`, the customer's
     *  messages after the last reply stay after the note, still to answer,
     *  and are returned. */
    private async leaveStaffHandledNote(
        conversationId: string,
        pickUp: boolean
    ): Promise<MessageEntity[]> {
        const recent = await this.messageRepository.findNewest(
            { conversation: conversationId, deletedAt: null } as any,
            HAND_BACK_RECENT_MESSAGES
        );
        // Switching the bot on and then resolving is one hand-back: one note.
        if (recent.at(-1)?.authorType === ENUM_MESSAGE_AUTHOR.SYSTEM) return [];

        const unanswered = pickUp ? unansweredTail(recent) : [];
        // An earlier hand-back already put its note before these messages
        // (its reply never went out): answer them, with no second note.
        const beforeTail = recent[recent.length - unanswered.length - 1];
        if (
            unanswered.length &&
            beforeTail?.authorType === ENUM_MESSAGE_AUTHOR.SYSTEM
        ) {
            return unanswered;
        }
        // Just before the first unanswered message: staff handled what came
        // before it, not what came after.
        const dateSent = unanswered.length
            ? new Date(new Date(unanswered[0].dateSent).getTime() - 1)
            : new Date();

        await this.messageRepository.create({
            conversation: { id: conversationId },
            direction: ENUM_MESSAGE_DIRECTION.OUTBOUND,
            authorType: ENUM_MESSAGE_AUTHOR.SYSTEM,
            authorId: ENUM_MESSAGE_AUTHOR.SYSTEM,
            text: STAFF_HANDLED_NOTE,
            dateSent,
            status: ENUM_MESSAGE_STATUS.SENT,
        } as any);
        return unanswered;
    }

    async setTimezone(
        conversationId: string,
        timezone: string | null
    ): Promise<ConversationEntity> {
        const updated = await this.conversationRepository.updateEntity(
            { id: conversationId },
            { timezone }
        );

        if (!updated) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        return updated;
    }

    async recordFallback(
        chatbotId: string,
        accountId: string,
        senderId: string,
        fallbackThreshold: number
    ): Promise<{ triggered: boolean; conversation: ConversationEntity }> {
        const conversation = await this.findOrCreate({
            chatbotId,
            accountId,
            senderId,
        });

        const newCount = (conversation.fallbackCount ?? 0) + 1;

        const updated = await this.conversationRepository.updateEntity(
            { id: conversation.id },
            { fallbackCount: newCount }
        );

        if (!updated) {
            return { triggered: false, conversation };
        }

        const triggered = newCount >= fallbackThreshold;
        return { triggered, conversation: updated };
    }

    /**
     * The handoff keyword the message contains, and whether it is the owner's
     * own (checked first, it wins) or from the default list. Null if none.
     * Diacritics are folded both ways (#617), since customers type Vietnamese
     * without them: "gap nhan vien" matches "gặp nhân viên".
     */
    detectHandoffKeywords(
        message: string,
        keywords: string[]
    ): IHandoffKeywordMatch | null {
        if (!message) return null;

        const plainMessage = plainText(message);
        const find = (list: string[]) =>
            list.find(keyword => plainMessage.includes(plainText(keyword)));

        const custom = find(keywords);
        if (custom) return { keyword: custom, source: 'custom' };
        const fallback = find(DEFAULT_HANDOFF_KEYWORDS);
        return fallback ? { keyword: fallback, source: 'default' } : null;
    }

    async touchLastMessage(
        chatbotId: string,
        accountId: string,
        senderId: string,
        at?: Date
    ): Promise<void> {
        const conversation =
            await this.conversationRepository.findByChatbotAccountSender(
                chatbotId,
                accountId,
                senderId
            );
        if (!conversation) return;

        // A live message is the newest by definition. An imported one carries
        // its own time and only moves the thread forward, so importing old
        // history never lifts a thread above today's chats.
        if (!at) {
            await this.conversationRepository.updateEntity(
                { id: conversation.id },
                { lastMessageAt: new Date() }
            );
            return;
        }
        await this.conversationRepository.updateEntity(
            {
                id: conversation.id,
                $or: [{ lastMessageAt: null }, { lastMessageAt: { $lt: at } }],
            },
            { lastMessageAt: at }
        );
    }

    async updateSenderProfile(
        id: string,
        patch: {
            senderName?: string;
            senderAvatar?: string | null;
            senderProfileFetchedAt: Date;
        }
    ): Promise<void> {
        await this.conversationRepository.updateEntity({ id }, patch as any);
    }

    async resetFallbackCount(conversationId: string): Promise<void> {
        await this.conversationRepository.updateEntity(
            { id: conversationId },
            { fallbackCount: 0 }
        );
    }

    mapGet(conversation: ConversationEntity): ConversationGetResponseDto {
        const dto = this.toDto(conversation);
        Object.assign(dto, this.resolveReactions(conversation));
        dto.canReplyTo = this.resolveCanReplyTo(conversation);
        dto.uploads = this.resolveUploads(conversation);
        return dto;
    }

    mapList(
        conversations: ConversationEntity[],
        unreadCounts?: Map<string, number>
    ): ConversationGetResponseDto[] {
        return conversations.map(c => {
            const dto = this.toDto(c);
            dto.unreadCount = unreadCounts?.get(c.id) ?? 0;
            // The staff brief is read in the conversation only; the polled
            // inbox list leaves it out.
            dto.handoffBrief = undefined;
            return dto;
        });
    }

    /**
     * The sender's name is the platform profile's. A channel with no profile
     * (the website widget's anonymous visitors) falls back to the customer's
     * own name once someone has set it, rather than leaving the inbox with a
     * raw id (#257).
     */
    private toDto(
        conversation: ConversationEntity
    ): ConversationGetResponseDto {
        const dto = plainToInstance(ConversationGetResponseDto, conversation, {
            excludeExtraneousValues: true,
        });
        // Detail and list queries both populate `contactPoint.customer`.
        const customer = this.loadedCustomer(conversation);
        dto.senderName ||= customer?.name ?? undefined;
        if (customer) dto.customerId = customer.id;
        return dto;
    }

    /**
     * The customer behind the conversation, when the query loaded it. Touching
     * properties of an uninitialised proxy throws
     * `ReferenceNotInitializedError`, so each hop is checked first.
     */
    private loadedCustomer(
        conversation: ConversationEntity
    ): { id: string; name?: string | null } | undefined {
        const cp = conversation.contactPoint as any;
        if (!cp || !wrap(cp).isInitialized()) return undefined;
        const customer = cp.customer;
        if (!customer) return undefined;
        // An FK proxy still exposes `id` safely; only the name needs loading.
        return wrap(customer).isInitialized() ? customer : { id: customer.id };
    }

    async markConversationRead(
        operatorId: string,
        conversationId: string
    ): Promise<void> {
        await this.conversationReadRepository.upsertRead(
            operatorId,
            conversationId
        );
    }

    async getUnreadCounts(
        operatorId: string,
        conversationIds: string[],
        workspaceId: string
    ): Promise<Map<string, number>> {
        return this.conversationReadRepository.getUnreadCounts(
            operatorId,
            conversationIds,
            workspaceId
        );
    }

    async triggerHandoff(
        conversation: ConversationEntity,
        workspaceId: string,
        reason: string,
        language?: string,
        tagId?: string
    ): Promise<ConversationEntity> {
        // Auto-escalation: turn the bot off and raise the alarm (handoffAt + notification).
        // This is what distinguishes an escalation from a quiet manual takeover.
        // It waits for staff, so it is open even if it was resolved before.
        // Read before the update: the repository assigns the patch onto this
        // same entity (identity map), so `handoffAt` is set right after it.
        const firstEpisode = !conversation.handoffAt;
        const updated = await this.conversationRepository.updateEntity(
            { id: conversation.id },
            {
                status: ENUM_CONVERSATION_STATUS.OPEN,
                resolvedAt: null,
                botEnabled: false,
                handoffAt: new Date(),
                handoffReason: reason,
                // A new handover gets its own brief. A repeat trigger keeps
                // the one staff read until the refresh replaces it.
                ...(firstEpisode ? { handoffBrief: null } : {}),
            }
        );

        if (!updated) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        // The dashboard's handoff rate counts these rows, one per episode: a
        // tag rule or guardrail can trigger again while `handoffAt` is still
        // set (staff clear it on resolve). Never fatal.
        if (firstEpisode)
            await this.activityService
                .createByBotWithWorkspace(workspaceId, {
                    action: ENUM_ACTIVITY_ACTION.CONVERSATION_HANDOFF,
                    subject: ENUM_POLICY_SUBJECT.CONVERSATION,
                    metadata: {
                        id: conversation.id,
                        name: conversation.senderName,
                        reason,
                        ...(tagId ? { tagId } : {}),
                    },
                })
                .catch((err: unknown) =>
                    this.logger.warn(
                        `Handoff activity for ${conversation.id} not logged: ${(err as Error).message}`
                    )
                );

        // Notify operators (all active workspace members)
        await this.notifyOperators(
            conversation.id,
            workspaceId,
            reason,
            language
        );
        // And email the owner and whoever can see conversations, once the
        // brief staff read instead of the whole chat is written. Only the
        // enqueue is awaited (Cloud Run throttles work left after the
        // response); it never rejects.
        const handoffAt =
            (updated as ConversationEntity).handoffAt ?? new Date();
        await this.briefs?.queue(conversation.id, `h${handoffAt.getTime()}`, {
            workspaceId,
            reason,
            language,
        });

        return updated;
    }

    /**
     * Tells the team a customer was tagged, without a handoff: the bot keeps
     * replying (#288). Same recipients as a handoff, in-app and by email.
     */
    async notifyTeam(
        conversation: ConversationEntity,
        workspaceId: string,
        tagName: string,
        language?: string
    ): Promise<void> {
        await this.notifyMembers(workspaceId, conversation.id, member =>
            this.notificationService.createTagNotice(member.user.id, {
                conversationId: conversation.id,
                workspaceId,
                workspaceSlug: member.workspace.slug,
                tagName,
                language,
            })
        );
        // Not awaited, like the handoff email (send never rejects).
        void this.handoffEmail?.send(
            conversation.id,
            workspaceId,
            'tag_notice',
            language,
            tagName
        );
    }

    async notifyOperators(
        conversationId: string,
        workspaceId: string,
        reason: string,
        language?: string
    ): Promise<void> {
        await this.notifyMembers(workspaceId, conversationId, member =>
            this.notificationService.createHandoff(member.user.id, {
                conversationId,
                workspaceId,
                workspaceSlug: member.workspace.slug,
                reason,
                language,
            })
        );
    }

    /**
     * Sends one notification to every active member who can read
     * conversations; never throws. A member whose role cannot open the
     * conversation would only get an alert they cannot act on (#CONV-C17).
     */
    private async notifyMembers(
        workspaceId: string,
        conversationId: string,
        notify: (member: WorkspaceMemberEntity) => Promise<unknown>
    ): Promise<void> {
        try {
            const members = (
                await this.workspaceMemberRepository.findActiveByWorkspace(
                    workspaceId
                )
            ).filter(canSeeConversations);

            if (!members || members.length === 0) {
                this.logger.warn(
                    `No active members in workspace ${workspaceId} to notify about conversation ${conversationId}`
                );
                return;
            }

            await Promise.all(
                members.map(member =>
                    notify(member).catch(err => {
                        this.logger.error(
                            `Failed to notify member ${member.user.id}: ${err.message}`
                        );
                    })
                )
            );

            this.logger.log(
                `Notified ${members.length} members about conversation ${conversationId}`
            );
        } catch (error) {
            this.logger.error(
                `Failed to notify members for conversation ${conversationId}: ${error.message}`
            );
        }
    }
}

/** The customer's messages after the last reply from staff or the bot,
 *  oldest first. */
function unansweredTail(rows: MessageEntity[]): MessageEntity[] {
    const lastReply = rows.findLastIndex(
        m => m.direction === ENUM_MESSAGE_DIRECTION.OUTBOUND
    );
    return rows.slice(lastReply + 1);
}
