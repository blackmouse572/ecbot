import { NOTIFICATION_KIND_TOKEN_CREDITED } from 'src/modules/notification/constants/notification.kind.constant';
import { markdownToPlainText } from 'src/modules/notification/utils/markdown-to-plain-text.util';
import {
    IDatabaseCreateOptions,
    IDatabaseFindAllOptions,
    IDatabaseGetTotalOptions,
} from '@app/common/database/interfaces/database.interface';
import { MessageService } from '@app/common/message/services/message.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { IPaginationQueryOptions } from '../../../common/pagination/interfaces/pagination.interface';
import { PaginationService } from '../../../common/pagination/services/pagination.service';
import { NotificationCreateDto } from '../dtos/notification.create.dto';
import { NotificationListDto } from '../dtos/notification.list.dto';
import { NotificationUpdateDto } from '../dtos/notification.update.dto';
import { NotificationResponseDto } from '../dtos/response/notification.response.dto';
import {
    NotificationPriority,
    NotificationStatus,
    NotificationType,
} from '../enums/notification.enum';
import { NotificationEntity } from '../repository/entities/notification.entity';
import { NotificationRepository } from '../repository/repositories/notification.repository';
import { NotificationPushService } from './notification.push.service';
import { NOTIFICATION_HANDOFF_REASONS } from '@app/modules/notification/constants/notification.handoff.constant';

@Injectable()
export class NotificationService {
    constructor(
        private readonly notificationRepository: NotificationRepository,
        private readonly paginationService: PaginationService,
        private readonly messageService: MessageService,
        private readonly notificationPushService: NotificationPushService
    ) {}

    async findAll(find?: Record<string, any>): Promise<NotificationEntity[]> {
        return this.notificationRepository.find(find || {}, {
            populate: ['recipient', 'sender'],
        });
    }

    async findAllByWorkspace(
        workspaceId: string,
        _find?: Record<string, any>
    ): Promise<NotificationEntity[]> {
        // Filter by metadata data containing workspace info
        return this.notificationRepository.find(
            {
                workspace: workspaceId,
            },
            { populate: ['recipient', 'sender'] }
        );
    }

    async findAllByRecipient(
        recipientId: string,
        find?: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<NotificationEntity[]> {
        // No populate: the list never needs the user rows, and they hold
        // password hashes and MFA secrets.
        return this.notificationRepository.find(
            { ...find, recipient: recipientId },
            { ...options }
        );
    }

    /** The only shape a notification leaves the API in. */
    mapGet(notification: NotificationEntity): NotificationResponseDto {
        return plainToInstance(NotificationResponseDto, notification, {
            excludeExtraneousValues: true,
        });
    }

    mapList(notifications: NotificationEntity[]): NotificationResponseDto[] {
        return notifications.map(notification => this.mapGet(notification));
    }

    async findAllWithPagination(
        find: NotificationListDto,
        options: IPaginationQueryOptions
    ): Promise<{
        data: NotificationEntity[];
        totalData: number;
        totalPage: number;
    }> {
        const page = this.paginationService.page(
            options.defaultPerPage ? 1 : undefined
        );
        const perPage = this.paginationService.perPage(options.defaultPerPage);
        const offset = this.paginationService.offset(page, perPage);

        const filter: Record<string, any> = {};
        if (find.type) filter.type = find.type;
        if (find.status) filter.status = find.status;
        if (find.priority) filter.priority = find.priority;
        if (find.recipient) filter.recipient = find.recipient;
        if (find.sender) filter.sender = find.sender;

        const notifications = await this.notificationRepository.find(filter, {
            limit: perPage,
            offset,
            order: find._order
                ? { [find._order.field]: find._order.direction }
                : undefined,
            populate: ['recipient', 'sender'],
        });

        const totalData = await this.notificationRepository.getTotal(filter);
        const totalPage = this.paginationService.totalPage(totalData, perPage);

        return {
            data: notifications,
            totalData,
            totalPage,
        };
    }

    async findOneById(id: string): Promise<NotificationEntity> {
        return this.notificationRepository.findOne({ id });
    }

    async create(
        dto: NotificationCreateDto,
        options?: IDatabaseCreateOptions
    ): Promise<NotificationEntity> {
        const notification = {
            ...dto,
            scheduledAt: dto.scheduledAt
                ? new Date(dto.scheduledAt)
                : undefined,
            expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
        };

        const created: NotificationEntity =
            await this.notificationRepository.create<any>(
                notification,
                options
            );

        // Same moment as the bell, so the push and the badge agree.
        await this.notificationPushService.sendToUser(dto.recipient, created);

        return created;
    }

    async update(
        id: string,
        dto: NotificationUpdateDto,
        options?: IDatabaseCreateOptions
    ): Promise<NotificationEntity> {
        const notification = await this.findOneById(id);
        if (!notification) {
            throw new NotFoundException({
                message: 'notification.error.notFound',
                statusCode: 404,
            });
        }

        if (dto.status === NotificationStatus.READ) {
            notification.readAt = new Date();
        } else if (dto.status === NotificationStatus.ARCHIVED) {
            notification.archivedAt = new Date();
        }

        return this.notificationRepository.updateEntity(
            { id: id },
            notification,
            options
        );
    }

    async markAsRead(id: string): Promise<NotificationEntity> {
        return this.notificationRepository.markAsRead(id);
    }

    async markAsArchived(id: string): Promise<NotificationEntity> {
        return this.notificationRepository.markAsArchived(id);
    }

    async delete(id: string): Promise<NotificationEntity> {
        return this.notificationRepository.softDelete(
            await this.findOneById(id),
            {}
        );
    }

    async getTotal(
        find?: Record<string, any>,
        options?: IDatabaseGetTotalOptions
    ): Promise<number> {
        return this.notificationRepository.getTotal(find, options);
    }

    async getTotalByUser(
        userId: string,
        find?: Record<string, any>,
        options?: IDatabaseGetTotalOptions
    ): Promise<number> {
        const _find = {
            ...find,
            recipient: userId,
        };
        return this.notificationRepository.getTotal(_find, options);
    }

    async getUnreadCount(recipientId: string): Promise<number> {
        return this.notificationRepository.countUnreadByRecipient(recipientId);
    }

    async getUnreadCountByWorkspace(workspaceId: string): Promise<number> {
        return this.notificationRepository.getTotal({
            workspace: workspaceId,
            status: NotificationStatus.UNREAD,
        });
    }
    async markAllAsReadByRecipient(recipientId: string): Promise<void> {
        await this.notificationRepository.updateMany(
            {
                recipient: recipientId,
                status: NotificationStatus.UNREAD,
            },
            {
                status: NotificationStatus.READ,
                readAt: new Date(),
            }
        );
    }

    async deleteExpiredNotifications(): Promise<void> {
        const now = new Date();
        await this.notificationRepository.updateMany(
            {
                expiresAt: { $lt: now },
                deleted: false,
            },
            { deleted: true, deletedAt: now }
        );
    }

    async createWorkspaceInvitation(
        recipientId: string,
        senderId: string,
        workspace: {
            id: string;
            name: string;
            invitationLink: string;
            invitationId: string;
            inviterName: string;
        }
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.invitation.title'
            ),
            message: this.messageService.setMessage(
                'notification.invitation.message',
                {
                    properties: {
                        inviterName: workspace.inviterName,
                        workspaceName: workspace.name,
                    },
                }
            ),
            type: NotificationType.INVITATION,
            recipient: recipientId,
            sender: senderId,
            metadata: {
                actionUrl: workspace.invitationLink,
                actionText: this.messageService.setMessage(
                    'notification.invitation.accept'
                ),
                data: {
                    workspace: {
                        id: workspace.id,
                    },
                    invitationId: workspace.invitationId,
                    inviterId: senderId,
                },
            },
        });
    }

    async createWorkspaceActivity(
        recipientIds: string[],
        senderId: string,
        workspace: { id: string; name: string },
        activityMessage: string
    ): Promise<NotificationEntity[]> {
        const notifications = await Promise.all(
            recipientIds.map(recipientId =>
                this.create({
                    title: this.messageService.setMessage(
                        'notification.activity.title'
                    ),
                    message: activityMessage,
                    type: NotificationType.ACTIVITY,
                    recipient: recipientId,
                    sender: senderId,
                    metadata: {
                        actionUrl: `/workspace/${workspace.id}`,
                        actionText: this.messageService.setMessage(
                            'notification.activity.actionText'
                        ),
                        data: {
                            activityType: 'workspace_update',
                            workspace: {
                                id: workspace.id,
                            },
                        },
                    },
                })
            )
        );

        return notifications;
    }

    async createAccountBlocked(
        recipientId: string,
        account: { id: string; name: string },
        reconnectUrl: string
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.accountBlocked.title'
            ),
            message: this.messageService.setMessage(
                'notification.accountBlocked.message',
                { properties: { accountName: account.name } }
            ),
            type: NotificationType.WARNING,
            recipient: recipientId,
            metadata: {
                actionUrl: reconnectUrl,
                actionText: this.messageService.setMessage(
                    'notification.accountBlocked.actionText'
                ),
                data: {
                    account: { id: account.id },
                },
            },
        });
    }

    async createTokenCredited(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            amount: number;
            note?: string;
        }
    ): Promise<NotificationEntity> {
        // The note is Markdown for the app's dialog; the bell row and push
        // alert get it as plain text in the template's `{note}` slot.
        // A blank note is no note: the app opens no dialog for one either.
        const markdown = data.note?.trim() || undefined;
        const note = markdown
            ? this.messageService.setMessage(
                  'notification.tokenCredited.note',
                  {
                      properties: { note: markdownToPlainText(markdown) },
                  }
              )
            : '';
        return this.create({
            title: this.messageService.setMessage(
                'notification.tokenCredited.title'
            ),
            message: this.messageService.setMessage(
                'notification.tokenCredited.message',
                {
                    // Raw number, not `toLocaleString('en-US')` — the message is
                    // rendered per recipient language, and hardcoding English
                    // grouping put "1,000,000" in front of Vietnamese owners.
                    properties: {
                        workspaceName: data.workspaceName,
                        amount: data.amount,
                        note,
                    },
                }
            ),
            type: NotificationType.SUCCESS,
            priority: NotificationPriority.MEDIUM,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/usage`,
                actionText: this.messageService.setMessage(
                    'notification.tokenCredited.actionText'
                ),
                data: {
                    kind: NOTIFICATION_KIND_TOKEN_CREDITED,
                    amount: data.amount,
                    note: markdown,
                },
            },
        });
    }

    async createLowTokenBalance(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            usedPercent: number;
        }
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.lowTokenBalance.title'
            ),
            message: this.messageService.setMessage(
                'notification.lowTokenBalance.message',
                {
                    properties: {
                        workspaceName: data.workspaceName,
                        usedPercent: data.usedPercent,
                    },
                }
            ),
            type: NotificationType.WARNING,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/usage`,
                actionText: this.messageService.setMessage(
                    'notification.lowTokenBalance.actionText'
                ),
                data: { usedPercent: data.usedPercent },
            },
        });
    }

    async createSubscriptionPlanChanged(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            fromPlan: string;
            toPlan: string;
            note?: string;
            scheduledOn?: string;
        }
    ): Promise<NotificationEntity> {
        const scheduled = Boolean(data.scheduledOn);
        // The templates carry a `{note}` slot, so editors control where the
        // note sits in each language's copy; when there is no note the slot
        // interpolates the empty string. Only the scheduled template uses
        // {scheduledOn} and only the immediate one mentions the old plan.
        const note = data.note
            ? this.messageService.setMessage(
                  'notification.subscriptionPlanChanged.note',
                  { properties: { note: data.note } }
              )
            : '';
        const message = this.messageService.setMessage(
            scheduled
                ? 'notification.subscriptionPlanChanged.scheduledMessage'
                : 'notification.subscriptionPlanChanged.message',
            {
                properties: {
                    workspaceName: data.workspaceName,
                    toPlan: data.toPlan,
                    ...(scheduled
                        ? { scheduledOn: data.scheduledOn }
                        : { fromPlan: data.fromPlan }),
                    note,
                },
            }
        );

        return this.create({
            title: this.messageService.setMessage(
                scheduled
                    ? 'notification.subscriptionPlanChanged.scheduledTitle'
                    : 'notification.subscriptionPlanChanged.title'
            ),
            message: message,
            type: NotificationType.SUCCESS,
            priority: NotificationPriority.MEDIUM,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/usage`,
                actionText: this.messageService.setMessage(
                    'notification.subscriptionPlanChanged.actionText'
                ),
                data: {
                    fromPlan: data.fromPlan,
                    toPlan: data.toPlan,
                    note: data.note,
                },
            },
        });
    }

    async createSubscriptionCanceled(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            planName: string;
            periodEnd: string;
            reason?: string;
        }
    ): Promise<NotificationEntity> {
        // The template carries a `{note}` slot; when there is no reason the
        // slot interpolates the empty string.
        const note = data.reason
            ? this.messageService.setMessage(
                  'notification.subscriptionCanceled.note',
                  { properties: { note: data.reason } }
              )
            : '';
        const message = this.messageService.setMessage(
            'notification.subscriptionCanceled.message',
            {
                properties: {
                    workspaceName: data.workspaceName,
                    planName: data.planName,
                    periodEnd: data.periodEnd,
                    note,
                },
            }
        );

        return this.create({
            title: this.messageService.setMessage(
                'notification.subscriptionCanceled.title'
            ),
            message: message,
            type: NotificationType.SUCCESS,
            priority: NotificationPriority.MEDIUM,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/usage`,
                actionText: this.messageService.setMessage(
                    'notification.subscriptionCanceled.actionText'
                ),
                data: {
                    planName: data.planName,
                    reason: data.reason,
                },
            },
        });
    }

    async createSubscriptionResumed(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            planName: string;
        }
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.subscriptionResumed.title'
            ),
            message: this.messageService.setMessage(
                'notification.subscriptionResumed.message',
                {
                    properties: {
                        workspaceName: data.workspaceName,
                        planName: data.planName,
                    },
                }
            ),
            type: NotificationType.SUCCESS,
            priority: NotificationPriority.MEDIUM,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/usage`,
                actionText: this.messageService.setMessage(
                    'notification.subscriptionResumed.actionText'
                ),
                data: { planName: data.planName },
            },
        });
    }

    /**
     * A plan paid one period at a time (bank transfer) ends soon unless the
     * owner pays for the next period. The email says the same.
     */
    async createPlanRenewalReminder(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            planName: string;
            periodEnd: string;
        }
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.planRenewalReminder.title'
            ),
            message: this.messageService.setMessage(
                'notification.planRenewalReminder.message',
                {
                    properties: {
                        workspaceName: data.workspaceName,
                        planName: data.planName,
                        periodEnd: data.periodEnd,
                    },
                }
            ),
            type: NotificationType.WARNING,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/settings/billing`,
                actionText: this.messageService.setMessage(
                    'notification.planRenewalReminder.actionText'
                ),
                data: { planName: data.planName, periodEnd: data.periodEnd },
            },
        });
    }

    /** That plan's period ended unpaid: the workspace is on the free plan now. */
    async createPlanExpired(
        recipientId: string,
        workspaceId: string,
        data: {
            workspaceName: string;
            workspaceSlug: string;
            planName: string;
        }
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.planExpired.title'
            ),
            message: this.messageService.setMessage(
                'notification.planExpired.message',
                {
                    properties: {
                        workspaceName: data.workspaceName,
                        planName: data.planName,
                    },
                }
            ),
            type: NotificationType.WARNING,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionUrl: `/${data.workspaceSlug}/settings/billing`,
                actionText: this.messageService.setMessage(
                    'notification.planExpired.actionText'
                ),
                data: { planName: data.planName },
            },
        });
    }

    /**
     * Billing was never seeded, so workspace creation could not attach a plan
     * and `TokenGuardService` will refuse every turn. The operator log names
     * the fix, but only staff see it — this is the owner's side of that.
     */
    async createWorkspaceNoPlan(
        recipientId: string,
        workspaceId: string,
        workspaceName: string
    ): Promise<NotificationEntity> {
        return this.create({
            title: this.messageService.setMessage(
                'notification.workspaceNoPlan.title'
            ),
            message: this.messageService.setMessage(
                'notification.workspaceNoPlan.message',
                { properties: { workspaceName } }
            ),
            type: NotificationType.WARNING,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            workspace: workspaceId,
            metadata: {
                actionText: this.messageService.setMessage(
                    'notification.workspaceNoPlan.actionText'
                ),
            },
        });
    }

    /**
     * A conversation was handed to a person. The reason code (keyword_trigger,
     * a guardrail name, ...) is turned into a sentence the owner can read, in
     * `language` (the chatbot's) when given, else the server default.
     */
    async createHandoff(
        recipientId: string,
        data: {
            conversationId: string;
            workspaceId: string;
            workspaceSlug: string;
            reason: string;
            language?: string;
        }
    ): Promise<NotificationEntity> {
        const { conversationId, workspaceId, workspaceSlug, reason, language } =
            data;
        const reasonKey = (
            NOTIFICATION_HANDOFF_REASONS as readonly string[]
        ).includes(reason)
            ? reason
            : 'other';

        return this.create({
            title: this.messageService.setMessage(
                'notification.handoff.title',
                {
                    customLanguage: language,
                }
            ),
            message: this.messageService.setMessage(
                'notification.handoff.message',
                {
                    customLanguage: language,
                    properties: {
                        reason: this.messageService.setMessage(
                            `notification.handoff.reason.${reasonKey}`,
                            { customLanguage: language }
                        ),
                    },
                }
            ),
            type: NotificationType.WARNING,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            metadata: {
                actionUrl: `/${workspaceSlug}/conversations/${conversationId}`,
                actionText: this.messageService.setMessage(
                    'notification.handoff.actionText',
                    { customLanguage: language }
                ),
                data: { conversationId, workspaceId, reason },
            },
        });
    }

    /**
     * The bot saved an order from chat: one waiting for staff to close, one
     * it closed itself, or one whose prices staff should check.
     */
    async createOrderNotice(
        recipientId: string,
        data: {
            orderId: string;
            workspaceId: string;
            workspaceSlug: string;
            kind: 'pending' | 'confirmed' | 'review';
            customerName: string;
            items: number;
            total: number;
            currency: string;
            language?: string;
        }
    ): Promise<NotificationEntity> {
        const { orderId, workspaceId, workspaceSlug, kind, language } = data;
        const title = {
            pending: 'notification.orderNotice.titlePending',
            confirmed: 'notification.orderNotice.titleConfirmed',
            review: 'notification.orderNotice.titleReview',
        }[kind];
        const total =
            data.total > 0
                ? ` · ${new Intl.NumberFormat(language === 'en' ? 'en-US' : 'vi-VN', { style: 'currency', currency: data.currency }).format(data.total)}`
                : '';

        return this.create({
            title: this.messageService.setMessage(title, {
                customLanguage: language,
            }),
            message: this.messageService.setMessage(
                'notification.orderNotice.message',
                {
                    customLanguage: language,
                    properties: {
                        customer: data.customerName,
                        items: data.items,
                        total,
                    },
                }
            ),
            type: NotificationType.INFO,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            metadata: {
                actionUrl: `/${workspaceSlug}/orders?order=${orderId}`,
                actionText: this.messageService.setMessage(
                    'notification.orderNotice.actionText',
                    { customLanguage: language }
                ),
                data: { kind: 'order', workspaceId, orderId },
            },
        });
    }

    /** A customer got a notify-only tag; the assistant keeps replying (#288). */
    async createTagNotice(
        recipientId: string,
        data: {
            conversationId: string;
            workspaceId: string;
            workspaceSlug: string;
            tagName: string;
            language?: string;
        }
    ): Promise<NotificationEntity> {
        const {
            conversationId,
            workspaceId,
            workspaceSlug,
            tagName,
            language,
        } = data;

        return this.create({
            title: this.messageService.setMessage(
                'notification.tagNotice.title',
                { customLanguage: language, properties: { tag: tagName } }
            ),
            message: this.messageService.setMessage(
                'notification.tagNotice.message',
                { customLanguage: language }
            ),
            type: NotificationType.INFO,
            priority: NotificationPriority.HIGH,
            recipient: recipientId,
            metadata: {
                actionUrl: `/${workspaceSlug}/conversations/${conversationId}`,
                actionText: this.messageService.setMessage(
                    'notification.handoff.actionText',
                    { customLanguage: language }
                ),
                // No conversationId: the app reads it as a handoff marker.
                data: { kind: 'tag_notice', workspaceId, tagName },
            },
        });
    }

    async createRequestToJoinWorkspace(
        recipientId: string,
        senderId: string,
        data: {
            requestId: string;
            workspace: { id: string; name: string; slug: string };
            requestorName: string;
        }
    ): Promise<NotificationEntity> {
        const title = this.messageService.setMessage(
            'notification.requests.joinWorkspace.title'
        );
        const message = this.messageService.setMessage(
            'notification.requests.joinWorkspace.message',
            {
                properties: {
                    requestorName: data.requestorName,
                },
            }
        );
        const { workspace, requestId, requestorName } = data;

        return await this.create({
            title,
            message,
            type: NotificationType.REQUEST,
            recipient: recipientId,
            sender: senderId,
            metadata: {
                actionUrl: `/${workspace.slug}/settings/members/join-requests`,
                actionText: this.messageService.setMessage(
                    'notification.requests.action.view'
                ),
                data: {
                    requestId,
                    workspace: {
                        id: workspace.id,
                        name: workspace.name,
                    },
                    requestorName,
                },
            },
        });
    }
}
