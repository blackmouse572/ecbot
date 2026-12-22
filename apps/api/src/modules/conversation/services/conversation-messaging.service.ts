import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import {
    OutboundMessage,
    text as toText,
} from '@app/modules/platform/interfaces/message-model';
import { PlatformAdapterRegistry } from '@app/modules/platform/services/platform-adapter.registry';
import { ToolInvocationEntity } from '@app/modules/tool/repository/entities/tool-invocation.entity';
import { ToolInvocationRepository } from '@app/modules/tool/repository/repositories/tool-invocation.repository';
import { ENUM_TOOL_INVOCATION_STATUS } from '@app/modules/tool/enums/tool-invocation-status.enum';
import { ENUM_TOOL_KIND } from '@app/modules/tool/enums/tool-kind.enum';
import { UserRepository } from '@app/modules/user/repository/repositories/user.repository';
import {
    BadRequestException,
    HttpException,
    Injectable,
    Logger,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import {
    MESSAGE_MEDIA_EXTENSIONS,
    MESSAGE_MEDIA_KEY_PREFIX,
} from '../constants/message-media.constant';
import {
    IChatUpload,
    IMessageReplyTo,
    IStoredChatUpload,
} from '../interfaces/message-media.interface';
import {
    quoteText,
    uploadType,
    withinChatUploadLimits,
} from '../utils/message-attachment';
import { ModuleRef } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { randomUUID as uuidV4 } from 'node:crypto';
import {
    MessageGetResponseDto,
    ToolCallSerialization,
} from '../dtos/response/message.get.response.dto';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
    ENUM_MESSAGE_STATUS,
} from '../enums/message.enum';
import { ConversationEntity } from '../repository/entities/conversation.entity';
import { MessageEntity } from '../repository/entities/message.entity';
import { ConversationRepository } from '../repository/repositories/conversation.repository';
import { MessageRepository } from '../repository/repositories/message.repository';
import { MessageMediaService } from './message-media.service';
import { ENUM_CONVERSATION_ACTIVITY_KIND } from '../enums/conversation-activity.enum';
import { IReplyActivity } from '../interfaces/conversation-activity.interface';
import { ConversationActivityEntity } from '../repository/entities/conversation-activity.entity';
import { ConversationActivityRepository } from '../repository/repositories/conversation-activity.repository';
import { messageReceipt } from '../utils/message-receipt.util';
import { toReplyToDto } from '../utils/message-reply-to.util';

/**
 * Dispatches operator-initiated messages to the customer's platform via the
 * PlatformAdapterRegistry. The registry resolves the correct PlatformAdapter
 * from account.type — each adapter wraps platform-specific HTTP calls behind
 * flat sendMessage / fetchSenderProfile / markRead / startTyping methods.
 */
/**
 * users.id is a uuid column; author ids that are not uuids belong to other
 * systems (a platform page id on an imported message) and must be filtered
 * out before any lookup against it.
 */
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ConversationMessagingService {
    private readonly logger = new Logger(ConversationMessagingService.name);

    constructor(
        private readonly conversationRepository: ConversationRepository,
        private readonly messageRepository: MessageRepository,
        private readonly userRepository: UserRepository,
        private readonly toolInvocationRepository: ToolInvocationRepository,
        private readonly moduleRef: ModuleRef,
        private readonly messageMedia: MessageMediaService,
        private readonly conversationActivityRepository: ConversationActivityRepository
    ) {}

    private get platformRegistry(): PlatformAdapterRegistry {
        return this.moduleRef.get(PlatformAdapterRegistry, { strict: false });
    }

    /**
     * Stores a photo or file the operator attaches in the inbox, in the
     * conversation's folder. Refused unless the customer's channel takes that
     * kind, type and size, so the send that follows cannot fail on a limit.
     */
    async saveAttachment(
        conversationId: string,
        workspaceId: string,
        upload: IChatUpload
    ): Promise<IStoredChatUpload> {
        const conversation = await this.findWithAccount(
            conversationId,
            workspaceId
        );
        const account = conversation.account as AccountEntity;
        const uploads = this.platformRegistry.get(account.type).capabilities
            .uploads;
        const kind = MESSAGE_MEDIA_EXTENSIONS[upload.mimetype]
            ? 'image'
            : 'file';
        const limit = uploads?.[kind];
        const saved =
            limit &&
            limit.types.includes(upload.mimetype) &&
            upload.size <= limit.maxBytes
                ? await this.messageMedia.saveUpload(
                      `${MESSAGE_MEDIA_KEY_PREFIX}/${conversationId}`,
                      upload
                  )
                : undefined;
        if (!saved) {
            throw new UnprocessableEntityException({
                message: 'conversation.error.attachmentNotSupported',
                statusCode: 422,
            });
        }
        return saved;
    }

    private async findWithAccount(
        conversationId: string,
        workspaceId: string
    ): Promise<ConversationEntity> {
        const conversation =
            await this.conversationRepository.findOneByIdInWorkspace(
                conversationId,
                workspaceId,
                { populate: ['account'] }
            );
        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }
        return conversation;
    }

    async sendOperatorReply(
        conversationId: string,
        workspaceId: string,
        operatorId: string,
        text: string,
        uploads: { key: string; name?: string }[] = [],
        replyToMessageId?: string
    ): Promise<MessageEntity> {
        const conversation = await this.findWithAccount(
            conversationId,
            workspaceId
        );

        // Only files stored for this conversation, and either one file or up
        // to 10 photos, as the reply box allows.
        const folder = `${MESSAGE_MEDIA_KEY_PREFIX}/${conversationId}/`;
        const attachments = withinChatUploadLimits(
            uploads.flatMap(({ key, name }) =>
                key.startsWith(folder)
                    ? [{ type: uploadType(key), key, ...(name && { name }) }]
                    : []
            )
        );
        if (!text.trim() && !attachments.length) {
            throw new BadRequestException({
                message: 'conversation.error.emptyMessage',
                statusCode: 400,
            });
        }

        const account = conversation.account as AccountEntity;
        const clientNonce = uuidV4();
        // Store a quote only where the channel shows one; elsewhere the reply
        // goes out, and is kept, as a plain message.
        const replyTo =
            replyToMessageId && this.canQuote(account)
                ? await this.quotedMessage(conversationId, replyToMessageId)
                : undefined;

        const message = await this.messageRepository.insertPendingOutbound(
            conversationId,
            clientNonce,
            {
                authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                authorId: operatorId,
                text,
                ...(attachments.length && { attachments }),
                ...(replyTo && { replyTo }),
                dateSent: new Date(),
            }
        );

        try {
            const adapter = this.platformRegistry.get(account.type);
            // Each photo or file goes out as its own platform message, then
            // the text; the row keeps the last platform id. The first one
            // carries the quote, so the customer sees it on top.
            let externalId = '';
            let quote = replyTo?.externalId;
            const send = async (msg: OutboundMessage) => {
                ({ externalId } = await adapter.sendMessage(
                    account,
                    conversation.senderId,
                    quote ? { ...msg, replyToExternalId: quote } : msg
                ));
                quote = undefined;
            };
            for (const attachment of attachments) {
                await send(await this.messageMedia.toOutbound(attachment));
            }
            if (text.trim()) await send(toText(text));
            await this.messageRepository.markOutboundSent(
                clientNonce,
                externalId
            );
            message.status = ENUM_MESSAGE_STATUS.SENT;
            message.externalId = externalId;
        } catch (err) {
            this.logger.error(
                `Platform send failed for conversation ${conversationId}: ${err.message}`
            );
            await this.messageRepository.markOutboundFailed(clientNonce);
            message.status = ENUM_MESSAGE_STATUS.FAILED;
            // KakaoTalk takes one reply per customer message, within 5
            // minutes: say so, a retry can't help until they write again.
            const windowClosed =
                err instanceof HttpException &&
                (err.getResponse() as { message?: unknown }).message ===
                    'kakao.error.replyWindowClosed';
            throw new UnprocessableEntityException({
                message: windowClosed
                    ? 'conversation.error.kakaoReplyWindowClosed'
                    : 'conversation.error.messageSendFailed',
                statusCode: 422,
            });
        }

        return message;
    }

    private canQuote(account: AccountEntity): boolean {
        try {
            return !!this.platformRegistry.get(account.type).capabilities
                .replyTo;
        } catch {
            return false;
        }
    }

    /** The message an operator reply quotes; it must be in this
     *  conversation and known to the platform. */
    private async quotedMessage(
        conversationId: string,
        messageId: string
    ): Promise<IMessageReplyTo> {
        const quoted = await this.messageRepository.findOne({
            id: messageId,
            conversation: conversationId,
        } as any);
        if (!quoted?.externalId) {
            throw new NotFoundException({
                message: 'conversation.error.messageNotFound',
                statusCode: 404,
            });
        }
        return {
            kind: 'message',
            externalId: quoted.externalId,
            messageId: quoted.id,
            text: quoteText(quoted.text),
            fromCustomer: quoted.direction === ENUM_MESSAGE_DIRECTION.INBOUND,
        };
    }

    async reactToMessage(params: {
        conversationId: string;
        workspaceId: string;
        messageId: string;
        emoji: string;
        action: 'react' | 'unreact';
        operatorUserId: string;
    }): Promise<MessageGetResponseDto> {
        const {
            conversationId,
            workspaceId,
            messageId,
            emoji,
            action,
            operatorUserId,
        } = params;

        const conversation =
            await this.conversationRepository.findOneByIdInWorkspace(
                conversationId,
                workspaceId,
                { populate: ['account'] }
            );

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        const message = await this.messageRepository.findOne({
            id: messageId,
            conversation: conversationId,
        } as any);

        if (!message || !message.externalId) {
            throw new NotFoundException({
                message: 'conversation.error.messageNotFound',
                statusCode: 404,
            });
        }

        const account = conversation.account as AccountEntity;
        const adapter = this.platformRegistry.get(account.type);

        const { reactions } = adapter.capabilities;
        if (
            !reactions.outbound ||
            (action === 'unreact' && reactions.unreact === false)
        ) {
            throw new UnprocessableEntityException({
                message: 'conversation.error.reactionsNotSupported',
                statusCode: 422,
            });
        }

        await adapter.addReaction(
            account,
            conversation.senderId,
            message.externalId,
            emoji,
            action
        );

        const updated =
            (await this.messageRepository.applyReaction(
                conversationId,
                message.externalId,
                {
                    emoji,
                    actorType: 'operator',
                    actorId: operatorUserId,
                    action,
                }
            )) ?? message;

        const userNameMap = await this.buildUserNameMap([updated]);
        return await this.mapMessage(updated, conversation, userNameMap);
    }

    async listMessages(
        conversationId: string,
        workspaceId: string,
        options?: { limit?: number; offset?: number }
    ): Promise<{
        messages: MessageEntity[];
        conversation: ConversationEntity;
        total: number;
    }> {
        const conversation =
            await this.conversationRepository.findOneByIdInWorkspace(
                conversationId,
                workspaceId,
                // account: page messages sent outside eccho are named after it
                { populate: ['chatbot', 'account'] }
            );
        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }
        const [messages, total] = await Promise.all([
            this.messageRepository.findByConversation(conversationId, options),
            this.messageRepository.countByConversation(conversationId),
        ]);
        return { messages, conversation, total };
    }

    /**
     * Load ToolInvocation rows joined to a conversation, optionally bounded by
     * the time range of the messages currently visible (so paginated message
     * pages only fetch invocations that could possibly attach to them).
     */
    async listToolInvocations(
        conversationId: string,
        range?: { from?: Date; to?: Date }
    ): Promise<ToolInvocationEntity[]> {
        const where: Record<string, unknown> = { conversationId };
        if (range?.from || range?.to) {
            const createdAt: Record<string, Date> = {};
            if (range.from) createdAt['$gte'] = range.from;
            if (range.to) createdAt['$lte'] = range.to;
            where.createdAt = createdAt;
        }
        return this.toolInvocationRepository.find(where as any, {
            orderBy: { createdAt: 'ASC' } as any,
            populate: ['tool'],
        });
    }

    /** Store what the agent did for a reply that reached the customer (#286). */
    async recordActivities(
        conversationId: string,
        activities: IReplyActivity[]
    ): Promise<void> {
        await this.conversationActivityRepository.insertForReply(
            conversationId,
            activities
        );
    }

    /** Activities of a conversation, bounded like `listToolInvocations`. */
    async listActivities(
        conversationId: string,
        range?: { from?: Date; to?: Date }
    ): Promise<ConversationActivityEntity[]> {
        return this.conversationActivityRepository.findByConversation(
            conversationId,
            range
        );
    }

    async mapMessage(
        message: MessageEntity,
        conversation?: ConversationEntity,
        userNameMap?: Map<string, string>
    ): Promise<MessageGetResponseDto> {
        const dto = plainToInstance(MessageGetResponseDto, message, {
            excludeExtraneousValues: true,
        });
        dto.author = this.resolveAuthor(message, conversation, userNameMap);
        dto.reactions = message.reactions ?? [];
        dto.replyTo = toReplyToDto(message.replyTo);
        dto.receipt = messageReceipt(message, conversation);
        // Stored images carry a private key; the inbox gets a short-lived url.
        dto.attachments = await this.messageMedia.resolve(
            message.attachments,
            message.conversation.id
        );
        return dto;
    }

    /**
     * Map messages to DTOs, resolving author names and splicing persisted tool
     * invocations and agent activities (skills, built-in tools, knowledge
     * searches) under the nearest-following BOT message, in the order they
     * happened.
     */
    async mapMessages(
        messages: MessageEntity[],
        conversation?: ConversationEntity,
        userNameMap?: Map<string, string>,
        invocations: ToolInvocationEntity[] = [],
        activities: ConversationActivityEntity[] = []
    ): Promise<MessageGetResponseDto[]> {
        const dtos = await Promise.all(
            messages.map(m => this.mapMessage(m, conversation, userNameMap))
        );

        // A silent turn sits under the customer message it left unanswered:
        // the newest inbound one at or before it.
        for (const act of activities) {
            if (act.kind !== ENUM_CONVERSATION_ACTIVITY_KIND.NO_REPLY) continue;
            const idx = messages.findLastIndex(
                m =>
                    m.direction === ENUM_MESSAGE_DIRECTION.INBOUND &&
                    m.dateSent.getTime() <= act.createdAt.getTime()
            );
            if (idx !== -1)
                dtos[idx].noReply = act.label ? { reason: act.label } : {};
        }
        activities = activities.filter(
            a => a.kind !== ENUM_CONVERSATION_ACTIVITY_KIND.NO_REPLY
        );

        const botIndices = messages.flatMap((m, i) =>
            m.authorType === ENUM_MESSAGE_AUTHOR.BOT ? [i] : []
        );

        if (!botIndices.length) return dtos;

        const steps = [
            ...invocations.map(inv => ({
                at: inv.createdAt,
                apply: (dto: MessageGetResponseDto) =>
                    (dto.toolCalls ??= []).push(this.serializeInvocation(inv)),
            })),
            ...activities.map(act => ({
                at: act.createdAt,
                apply: (dto: MessageGetResponseDto) =>
                    this.applyActivity(dto, act),
            })),
        ].sort((a, b) => a.at.getTime() - b.at.getTime());

        for (const step of steps) {
            // The nearest BOT message whose dateSent is >= the step: the reply
            // is persisted *after* the agent acted, so the step precedes it.
            // A step later than every BOT message in this page attaches to the
            // last one so it's still visible.
            const targetIdx =
                botIndices.find(
                    i => messages[i].dateSent.getTime() >= step.at.getTime()
                ) ?? botIndices[botIndices.length - 1];
            step.apply(dtos[targetIdx]);
        }

        return dtos;
    }

    /**
     * A skill load reads as a skill step, a built-in tool call as its own step,
     * a knowledge search as its count.
     */
    private applyActivity(
        dto: MessageGetResponseDto,
        act: ConversationActivityEntity
    ): void {
        if (act.kind === ENUM_CONVERSATION_ACTIVITY_KIND.SKILL) {
            (dto.toolCalls ??= []).push({
                invocationId: act.id,
                toolName: 'load_skill',
                args: act.label ? { slug: act.label } : {},
                status: 'success',
                kind: 'skill',
            });
        } else if (act.kind === ENUM_CONVERSATION_ACTIVITY_KIND.TOOL) {
            const tool = act.payload?.tool;
            (dto.toolCalls ??= []).push({
                invocationId: act.id,
                toolName: act.label ?? 'unknown',
                args: tool?.args ?? {},
                status: tool?.error !== undefined ? 'error' : 'success',
                ...(tool?.result !== undefined && { result: tool.result }),
                ...(tool?.error !== undefined && { error: tool.error }),
                ...(tool?.kind && { kind: tool.kind }),
            });
        } else if (act.kind === ENUM_CONVERSATION_ACTIVITY_KIND.KNOWLEDGE) {
            dto.knowledgeCount = act.payload?.count;
            if (act.payload?.sources?.length) dto.sources = act.payload.sources;
        }
    }

    private serializeInvocation(
        inv: ToolInvocationEntity
    ): ToolCallSerialization {
        return {
            invocationId: inv.id,
            toolName: inv.tool?.displayName ?? 'unknown',
            actionName: inv.actionName,
            args: inv.inputArgs,
            status:
                inv.status === ENUM_TOOL_INVOCATION_STATUS.SUCCESS
                    ? 'success'
                    : 'error',
            result: inv.outputResult,
            error: inv.errorMessage,
            durationMs: inv.durationMs,
            // A deleted tool leaves no kind to report.
            ...(inv.tool?.kind && {
                kind: inv.tool.kind === ENUM_TOOL_KIND.HTTP ? 'http' : 'mcp',
            }),
        };
    }

    private resolveAuthor(
        message: MessageEntity,
        conversation?: ConversationEntity,
        userNameMap?: Map<string, string>
    ): { id: string; name: string } {
        const id = message.authorId;

        if (message.authorType === ENUM_MESSAGE_AUTHOR.OPERATOR) {
            // Imported page messages (adapter.reconcile, message_echoes) are
            // also OPERATOR, but authored outside eccho, so authorId is the
            // platform's page id and no user will ever match. Name them after
            // the account rather than showing a bare numeric id.
            const name =
                userNameMap?.get(id) ?? conversation?.account?.name ?? id;
            return { id, name };
        }

        if (message.authorType === ENUM_MESSAGE_AUTHOR.BOT) {
            // authorId is the chatbot's UUID in most cases; use the loaded chatbot name if available
            const name = conversation?.chatbot?.name ?? id;
            return { id, name };
        }

        // A platform note: nobody in the conversation wrote it.
        if (message.authorType === ENUM_MESSAGE_AUTHOR.SYSTEM) {
            return { id, name: id };
        }

        // USER message
        const name = conversation?.senderName ?? id;
        return { id, name };
    }

    /**
     * Builds a userId → name map for all OPERATOR messages in the provided list
     * by doing a single batch query against the users table.
     */
    async buildUserNameMap(
        messages: MessageEntity[]
    ): Promise<Map<string, string>> {
        // users.id is a uuid column, so nothing else may reach the query:
        // Postgres rejects the whole statement on the first bad value, which
        // used to fail the entire message list. Imported page messages are
        // OPERATOR carrying a numeric platform id — never an eccho user.
        const operatorIds = [
            ...new Set(
                messages.flatMap(m =>
                    m.authorType === ENUM_MESSAGE_AUTHOR.OPERATOR &&
                    UUID_PATTERN.test(m.authorId ?? '')
                        ? [m.authorId]
                        : []
                )
            ),
        ];

        if (operatorIds.length === 0) return new Map();

        const users = await this.userRepository.find({
            id: { $in: operatorIds },
        });

        const map = new Map<string, string>();
        for (const user of users) {
            map.set(user.id, user.name);
        }
        return map;
    }
}
