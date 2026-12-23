import {
    botActivityAction,
    statusActivityAction,
} from '../utils/conversation-activity-action.util';
import {
    IResponse,
    IResponsePaging,
} from '@app/common/response/interfaces/response.interface';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { UserParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import {
    WorkspacePayload,
    WorkspaceScopedProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    Controller,
    Get,
    NotFoundException,
    Param,
    Patch,
    Post,
    Query,
    ForbiddenException,
    UnprocessableEntityException,
    UploadedFile,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as multer from 'multer';
import { CHAT_UPLOAD_FILE_MAX_BYTES } from '../constants/message-media.constant';
import { ChatAttachmentResponseDto } from '../dtos/response/chat-attachment.response.dto';
import { ApiTags } from '@nestjs/swagger';
import {
    PaginationQuery,
    PaginationQueryFilterEqual,
    PaginationQueryFilterInBoolean,
    PaginationQueryFilterInEnum,
    PaginationQueryFilterNotNull,
} from 'src/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from 'src/common/pagination/dtos/pagination.list.dto';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from 'src/common/pagination/enums/pagination.enum';
import { PaginationService } from 'src/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from 'src/common/response/decorators/response.decorator';
import { ConversationReactToMessageRequestDto } from '../dtos/request/conversation.react-to-message.request.dto';
import { ConversationWorkspaceSendMessageRequestDto } from '../dtos/request/conversation.workspace.send-message.request.dto';
import { ConversationUpdateBotRequestDto } from '../dtos/request/conversation.update-bot.request.dto';
import { ConversationUpdateTimezoneRequestDto } from '../dtos/request/conversation.update-timezone.request.dto';
import { ConversationUpdateStatusRequestDto } from '../dtos/request/conversation.update-status.request.dto';
import { ConversationGetResponseDto } from '../dtos/response/conversation.get.response.dto';
import { ConversationCountsResponseDto } from '../dtos/response/conversation-counts.response.dto';
import { OrderService } from '@app/modules/order/services/order.service';
import { KnowledgeGapService } from '@app/modules/knowledge-base/services/knowledge-gap.service';
import { plainToInstance } from 'class-transformer';
import { MessageGetResponseDto } from '../dtos/response/message.get.response.dto';
import { ENUM_CONVERSATION_STATUS } from '../enums/conversation.enum';
import { ConversationMessagingService } from '../services/conversation-messaging.service';
import { ConversationService } from '../services/conversation.service';
import { conversationCustomerFilterFromQuery } from '../utils/conversation-customer-filter.util';
import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';
import { CustomerMarketingService } from '@app/modules/customer/services/customer-marketing.service';
import { CustomerTagAssignmentService } from '@app/modules/customer/services/customer-tag-assignment.service';
import { WorkspaceAbilityService } from '@app/modules/workspace/services/workspace-ability.service';
import { ENUM_POLICY_STATUS_CODE_ERROR } from '@app/modules/policy/enums/policy.status-code.enum';
import {
    ConversationWorkspaceCountsDoc,
    ConversationWorkspaceGetDoc,
    ConversationWorkspaceListDoc,
    ConversationWorkspaceListMessagesDoc,
    ConversationWorkspaceMarkReadDoc,
    ConversationWorkspaceReactToMessageDoc,
    ConversationWorkspaceAttachmentDoc,
    ConversationWorkspaceSendMessageDoc,
    ConversationWorkspaceUpdateBotDoc,
    ConversationWorkspaceUpdateTimezoneDoc,
    ConversationWorkspaceUpdateStatusDoc,
} from '../docs/conversation.workspace.doc';
import {
    CONVERSATION_DEFAULT_AVAILABLE_ORDER_BY,
    CONVERSATION_DEFAULT_AVAILABLE_SEARCH,
    CONVERSATION_DEFAULT_ORDER_BY,
    CONVERSATION_DEFAULT_STATUS,
    CONVERSATION_DEFAULT_ACCOUNT_TYPE,
} from '../constants/conversation.list.constant';

@ApiTags('modules.workspace.conversation')
@Controller({
    version: '1',
    path: '/:workspace/conversations',
})
export class ConversationWorkspaceController {
    constructor(
        private readonly conversationService: ConversationService,
        private readonly paginationService: PaginationService,
        private readonly conversationMessagingService: ConversationMessagingService,
        private readonly activityService: ActivityService,
        private readonly marketingService: CustomerMarketingService,
        private readonly tagAssignmentService: CustomerTagAssignmentService,
        private readonly abilityService: WorkspaceAbilityService,
        private readonly orderService: OrderService,
        private readonly knowledgeGapService: KnowledgeGapService
    ) {}

    @ConversationWorkspaceListDoc()
    @ResponsePaging('conversation.workspace.list')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user') operatorId: string,
        @PaginationQuery({
            availableSearch: CONVERSATION_DEFAULT_AVAILABLE_SEARCH,
            defaultOrderBy: CONVERSATION_DEFAULT_ORDER_BY,
            defaultOrderDirection: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
            availableOrderBy: CONVERSATION_DEFAULT_AVAILABLE_ORDER_BY,
        })
        { _search, _limit, _offset, _order }: PaginationListDto,
        @PaginationQueryFilterInEnum(
            'status',
            CONVERSATION_DEFAULT_STATUS,
            ENUM_CONVERSATION_STATUS
        )
        status: Record<string, any>,
        @PaginationQueryFilterInEnum(
            'account.type',
            CONVERSATION_DEFAULT_ACCOUNT_TYPE,
            ENUM_ACCOUNT_TYPE,
            { queryField: 'accountType' }
        )
        accountType: Record<string, any>,
        @PaginationQueryFilterEqual('account.id', { queryField: 'account' })
        account: Record<string, any>,
        @PaginationQueryFilterEqual('chatbot.id', { queryField: 'chatbot' })
        chatbot: Record<string, any>,
        @PaginationQueryFilterInBoolean('botEnabled', [true, false], {
            queryField: 'botEnabled',
        })
        botEnabled: Record<string, any>,
        @PaginationQueryFilterEqual('contactPoint.customer.id', {
            queryField: 'customer',
        })
        customer: Record<string, any>,
        @PaginationQueryFilterInEnum(
            'stage',
            undefined,
            ENUM_CUSTOMER_JOURNEY_STAGE
        )
        stage?: Record<string, any>,
        @PaginationQueryFilterEqual('tag', { raw: true })
        tag?: Record<string, any>,
        @AuthJwtPayload('type') userType?: ENUM_POLICY_ROLE_TYPE,
        // Unresolved handoffs only: resolving or reopening clears `handoffAt`.
        // A filter fragment like the ones above, so it stays out of the OpenAPI
        // contract the app casts (see the custom filters in useConversations).
        @PaginationQueryFilterNotNull('handoffAt', { queryField: 'needsStaff' })
        needsStaff?: Record<string, any>,
        // Lọc nhanh flags: '?pendingOrder=true' and '?openGap=true'. The
        // fragments only say the flag is on; the sub-queries come below.
        @PaginationQueryFilterNotNull('pendingOrder')
        pendingOrder?: Record<string, any>,
        @PaginationQueryFilterNotNull('openGap')
        openGap?: Record<string, any>
    ): Promise<IResponsePaging<ConversationGetResponseDto>> {
        const { stages, tagIds } = conversationCustomerFilterFromQuery(
            stage,
            tag
        );
        const reader = { id: operatorId, type: userType };
        // Tags and stages are customer labels: filtering on them needs the
        // customer read ability, not only the conversations one. Đơn chờ chốt
        // needs orders, Thiếu kiến thức the knowledge base.
        for (const [needed, subject] of [
            [
                !!(stages?.length || tagIds?.length),
                ENUM_POLICY_SUBJECT.CUSTOMER,
            ],
            [!!pendingOrder, ENUM_POLICY_SUBJECT.ORDER],
            [!!openGap, ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE],
        ] as const) {
            if (needed && !(await this.canRead(workspace, reader, subject))) {
                throw new ForbiddenException({
                    statusCode: ENUM_POLICY_STATUS_CODE_ERROR.ABILITY_FORBIDDEN,
                    message: 'policy.error.abilityForbidden',
                });
            }
        }
        const customerConditions = [
            ...(stages?.length
                ? [this.marketingService.customerListFilter({ stages })]
                : []),
            ...(tagIds?.length
                ? [this.tagAssignmentService.customerListFilter(tagIds)]
                : []),
        ];
        const find: Record<string, any> = {
            ..._search,
            ...status,
            ...accountType,
            ...account,
            ...chatbot,
            ...botEnabled,
            ...customer,
            ...needsStaff,
            // $and keeps these apart from the `customer` filter's contactPoint key.
            ...this.quickFilterFind(workspace.id, {
                customerConditions,
                pendingOrder: !!pendingOrder,
                openGap: !!openGap,
            }),
        };

        const [conversations, total] = await Promise.all([
            this.conversationService.findByWorkspace(workspace.id, find, {
                paging: { limit: _limit, offset: _offset },
                order: _order,
            }),
            this.conversationService.countByWorkspace(workspace.id, find),
        ]);

        const conversationIds = conversations.map(c => c.id);
        const unreadCounts = await this.conversationService.getUnreadCounts(
            operatorId,
            conversationIds,
            workspace.id
        );

        const totalPage = this.paginationService.totalPage(total, _limit);

        return {
            _pagination: { total, totalPage },
            data: this.conversationService.mapList(conversations, unreadCounts),
        };
    }

    @ConversationWorkspaceCountsDoc()
    @Response('conversation.workspace.counts')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/counts')
    async counts(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @AuthJwtPayload('user') operatorId: string,
        @AuthJwtPayload('type') userType?: ENUM_POLICY_ROLE_TYPE
    ): Promise<IResponse<ConversationCountsResponseDto>> {
        const reader = { id: operatorId, type: userType };
        const [canOrders, canKnowledge] = await Promise.all([
            this.canRead(workspace, reader, ENUM_POLICY_SUBJECT.ORDER),
            this.canRead(workspace, reader, ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE),
        ]);
        const countWhere = (pendingOrder: boolean, openGap: boolean) =>
            this.conversationService.countByWorkspace(
                workspace.id,
                this.quickFilterFind(workspace.id, { pendingOrder, openGap })
            );
        const [waiting, pendingOrder, openGap] = await Promise.all([
            this.conversationService.countWaiting(workspace.id),
            canOrders ? countWhere(true, false) : 0,
            canKnowledge ? countWhere(false, true) : 0,
        ]);

        return {
            data: plainToInstance(
                ConversationCountsResponseDto,
                { ...waiting, pendingOrder, openGap },
                { excludeExtraneousValues: true }
            ),
        };
    }

    @ConversationWorkspaceMarkReadDoc()
    @Response('conversation.workspace.markRead')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:id/read')
    async markRead(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<void> {
        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id
            );

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        await this.conversationService.markConversationRead(user.id, id);
    }

    @ConversationWorkspaceGetDoc()
    @Response('conversation.workspace.get')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:id')
    async get(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string
    ): Promise<IResponse<ConversationGetResponseDto>> {
        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id,
                {
                    populate: [
                        'account',
                        'chatbot',
                        'contactPoint',
                        'contactPoint.customer',
                    ],
                }
            );

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        return { data: this.conversationService.mapGet(conversation) };
    }

    @ConversationWorkspaceUpdateStatusDoc()
    @Response('conversation.workspace.updateStatus')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/:id/status')
    async updateStatus(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @Body() dto: ConversationUpdateStatusRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<ConversationGetResponseDto>> {
        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id
            );

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        // Read before the update: the service changes this same entity
        // (identity map), so afterwards it already holds the new value.
        const statusBefore = conversation.status;
        const updated = await this.conversationService.updateStatus(
            id,
            dto.status,
            dto.reason
        );

        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: statusActivityAction(statusBefore, dto.status),
            subject: ENUM_POLICY_SUBJECT.CONVERSATION,
            metadata: {
                id: conversation.id,
                name: conversation.senderName,
            },
        });

        return { data: this.conversationService.mapGet(updated) };
    }

    @ConversationWorkspaceUpdateBotDoc()
    @Response('conversation.workspace.updateBot')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/:id/bot')
    async updateBot(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @Body() dto: ConversationUpdateBotRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<ConversationGetResponseDto>> {
        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id
            );

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        // Read before the update: the service changes this same entity
        // (identity map), so afterwards it already holds the new value.
        const botBefore = conversation.botEnabled;
        const updated = await this.conversationService.setBotEnabled(
            id,
            dto.botEnabled,
            dto.reason
        );

        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: botActivityAction(botBefore, dto.botEnabled),
            subject: ENUM_POLICY_SUBJECT.CONVERSATION,
            metadata: {
                id: conversation.id,
                name: conversation.senderName,
            },
        });

        return { data: this.conversationService.mapGet(updated) };
    }

    @ConversationWorkspaceUpdateTimezoneDoc()
    @Response('conversation.workspace.updateTimezone')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/:id/timezone')
    async updateTimezone(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @Body() dto: ConversationUpdateTimezoneRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<ConversationGetResponseDto>> {
        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id
            );

        if (!conversation) {
            throw new NotFoundException({
                message: 'conversation.error.notFound',
                statusCode: 404,
            });
        }

        const updated = await this.conversationService.setTimezone(
            id,
            dto.timezone
        );

        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.CONVERSATION,
            metadata: {
                id: conversation.id,
                name: conversation.senderName,
            },
        });

        return { data: this.conversationService.mapGet(updated) };
    }

    @ConversationWorkspaceListMessagesDoc()
    @ResponsePaging('conversation.workspace.listMessages')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:id/messages')
    async listMessages(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @Query('page') page?: number,
        @Query('perPage') perPage?: number
    ): Promise<IResponsePaging<MessageGetResponseDto>> {
        const limit = perPage ? Math.min(+perPage, 100) : 50;
        const offset = page && page > 1 ? (page - 1) * limit : 0;

        const { messages, conversation, total } =
            await this.conversationMessagingService.listMessages(
                id,
                workspace.id,
                {
                    limit,
                    offset,
                }
            );

        const userNameMap =
            await this.conversationMessagingService.buildUserNameMap(messages);

        // Bound the tool-invocation query to the message page's timestamp range.
        // The lower edge uses a 5-minute buffer because invocations fire before
        // the BOT reply is persisted, so the earliest relevant invocation may
        // slightly precede the first message in the page.
        const range =
            messages.length > 0
                ? {
                      from: new Date(
                          messages[0].dateSent.getTime() - 5 * 60 * 1000
                      ),
                      to: messages[messages.length - 1].dateSent,
                  }
                : undefined;
        // A silent turn's NO_REPLY activity is written after the newest
        // message, so the newest page leaves its upper edge open. Older pages
        // keep it: their windows overlap on the lower buffer.
        const activityRange =
            range && offset === 0 ? { ...range, to: undefined } : range;
        const [invocations, activities] = await Promise.all([
            this.conversationMessagingService.listToolInvocations(id, range),
            this.conversationMessagingService.listActivities(id, activityRange),
        ]);

        return {
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, limit),
            },
            data: await this.conversationMessagingService.mapMessages(
                messages,
                conversation,
                userNameMap,
                invocations,
                activities
            ),
        };
    }

    @ConversationWorkspaceAttachmentDoc()
    @Response('conversation.attachment')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:id/attachments')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: multer.memoryStorage(),
            limits: { fileSize: CHAT_UPLOAD_FILE_MAX_BYTES, files: 1 },
        })
    )
    async uploadAttachment(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @UploadedFile() file?: Express.Multer.File
    ): Promise<IResponse<ChatAttachmentResponseDto>> {
        if (!file) {
            throw new UnprocessableEntityException({
                message: 'conversation.error.attachmentNotSupported',
                statusCode: 422,
            });
        }
        const saved = await this.conversationMessagingService.saveAttachment(
            id,
            workspace.id,
            file
        );
        return {
            data: { type: saved.type, key: saved.key, name: saved.name },
        };
    }

    @ConversationWorkspaceSendMessageDoc()
    @Response('conversation.workspace.sendMessage')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:id/messages')
    async sendMessage(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @Body() dto: ConversationWorkspaceSendMessageRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<MessageGetResponseDto>> {
        const message =
            await this.conversationMessagingService.sendOperatorReply(
                id,
                workspace.id,
                user.id,
                dto.text,
                dto.attachments,
                dto.replyToMessageId
            );

        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id
            );
        const userNameMap =
            await this.conversationMessagingService.buildUserNameMap([message]);

        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.CREATE,
            subject: ENUM_POLICY_SUBJECT.CONVERSATION,
            metadata: {
                id,
                name: conversation?.senderName,
            },
        });

        return {
            data: await this.conversationMessagingService.mapMessage(
                message,
                conversation ?? undefined,
                userNameMap
            ),
        };
    }

    @ConversationWorkspaceReactToMessageDoc()
    @Response('conversation.workspace.reactToMessage')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CONVERSATION,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/:id/messages/:messageId/reactions')
    async reactToMessage(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id') id: string,
        @Param('messageId') messageId: string,
        @Body() dto: ConversationReactToMessageRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<MessageGetResponseDto>> {
        const message = await this.conversationMessagingService.reactToMessage({
            conversationId: id,
            workspaceId: workspace.id,
            messageId,
            emoji: dto.emoji,
            action: dto.action,
            operatorUserId: user.id,
        });

        const conversation =
            await this.conversationService.findOneByIdInWorkspace(
                id,
                workspace.id
            );

        await this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.CONVERSATION,
            metadata: {
                id,
                name: conversation?.senderName,
            },
        });

        return { data: message };
    }

    private canRead(
        workspace: WorkspaceEntity,
        reader: { id: string; type: ENUM_POLICY_ROLE_TYPE },
        subject: ENUM_POLICY_SUBJECT
    ): Promise<boolean> {
        return this.abilityService.can(workspace, reader, {
            subject,
            action: [ENUM_POLICY_ACTION.READ],
        });
    }

    /**
     * The list's sub-query filters, under one `$and`: customer labels and
     * Đơn chờ chốt through the contact point's customer, Thiếu kiến thức on
     * the conversation itself.
     */
    private quickFilterFind(
        workspaceId: string,
        filters: {
            customerConditions?: Record<string, any>[];
            pendingOrder: boolean;
            openGap: boolean;
        }
    ): Record<string, any> {
        const conditions = [
            ...(filters.customerConditions?.length
                ? [
                      {
                          contactPoint: {
                              customer: { $and: filters.customerConditions },
                          },
                      },
                  ]
                : []),
            ...(filters.pendingOrder
                ? [
                      {
                          contactPoint: {
                              customer:
                                  this.orderService.pendingCustomerFilter(
                                      workspaceId
                                  ),
                          },
                      },
                  ]
                : []),
            ...(filters.openGap
                ? [this.knowledgeGapService.openConversationFilter(workspaceId)]
                : []),
        ];
        return conditions.length ? { $and: conditions } : {};
    }
}
