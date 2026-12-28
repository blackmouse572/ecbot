import { MessageService } from '@app/common/message/services/message.service';
import { ENUM_SEND_EMAIL_PROCESS } from '@app/modules/email/enums/email.enum';
import { NotificationType } from '@app/modules/notification/enums/notification.enum';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import { ENUM_USER_STATUS } from '@app/modules/user/enums/user.enum';
import { WorkspaceMemberRepository } from '@app/modules/workspace/repository/repositories/workspace-member.repository';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ENUM_MARKETING_POST_TARGET_STATUS as T } from '../enums/marketing-post.enum';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { canSeeMarketing } from '../utils/marketing-post-readers.util';

/** How much of the post the email quotes, so the reader knows which one. */
const EMAIL_POST_EXCERPT = 160;

/**
 * Tells the team a post did not go out on some accounts: bell + push, and an
 * email to each active member with an address. Never throws.
 */
@Injectable()
export class MarketingPostNoticeService {
    private readonly logger = new Logger(MarketingPostNoticeService.name);

    constructor(
        private readonly notificationService: NotificationService,
        private readonly workspaceMemberRepository: WorkspaceMemberRepository,
        private readonly messageService: MessageService,
        private readonly cloudTasksClient: CloudTasksQueueClient
    ) {}

    async failed(post: MarketingPostEntity): Promise<void> {
        try {
            const failed = post.targets
                .getItems()
                .filter(t => t.status === T.FAILED);
            const accounts = failed.map(t => t.account.name).join(', ');
            // The shop's chatbot language, as channel alerts use.
            const language = failed.find(
                t => t.account.chatbot?.primaryLanguage
            )?.account.chatbot?.primaryLanguage;
            // One row per role: a member with two roles covering Tiếp thị
            // would hear twice.
            const members = [
                ...new Map(
                    (
                        await this.workspaceMemberRepository.findActiveByWorkspace(
                            post.workspace.id
                        )
                    )
                        .filter(canSeeMarketing)
                        .map(member => [member.user.id, member])
                ).values(),
            ];
            await Promise.all(
                members.map(async member => {
                    const postsUrl = `/${member.workspace.slug}/marketing/posts?view=list&tab=FAILED`;
                    await this.bell(
                        post,
                        member.user.id,
                        accounts,
                        postsUrl,
                        language
                    );
                    await this.email(
                        post,
                        member.user,
                        accounts,
                        postsUrl,
                        language
                    );
                })
            );
        } catch (err: unknown) {
            this.logger.warn(
                `post failed notice for ${post.id} not sent: ${err}`
            );
        }
    }

    private bell(
        post: MarketingPostEntity,
        userId: string,
        accounts: string,
        postsUrl: string,
        language?: string
    ): Promise<unknown> {
        return this.notificationService
            .create({
                title: this.messageService.setMessage(
                    'marketingPost.notification.failed.title',
                    { customLanguage: language }
                ),
                message: this.messageService.setMessage(
                    'marketingPost.notification.failed.message',
                    { customLanguage: language, properties: { accounts } }
                ),
                type: NotificationType.ERROR,
                recipient: userId,
                metadata: {
                    actionUrl: postsUrl,
                    actionText: this.messageService.setMessage(
                        'marketingPost.notification.failed.actionText',
                        { customLanguage: language }
                    ),
                    data: { kind: 'post_failed', postId: post.id },
                },
            })
            .catch((err: unknown) =>
                this.logger.warn(
                    `post failed notice to ${userId} not sent: ${err}`
                )
            );
    }

    private async email(
        post: MarketingPostEntity,
        user: { id: string; email?: string; name?: string; status?: string },
        accounts: string,
        postsUrl: string,
        language?: string
    ): Promise<void> {
        if (!user.email || user.status !== ENUM_USER_STATUS.ACTIVE) return;
        await this.cloudTasksClient
            .enqueue(
                'email',
                ENUM_SEND_EMAIL_PROCESS.MARKETING_POST_FAILED,
                {
                    send: { email: user.email, name: user.name },
                    data: {
                        accounts,
                        postText: post.text.slice(0, EMAIL_POST_EXCERPT),
                        postsUrl,
                        language,
                    },
                },
                {
                    taskName: `${ENUM_SEND_EMAIL_PROCESS.MARKETING_POST_FAILED}-${post.id}-${user.id}-${randomUUID()}`,
                }
            )
            .catch((err: unknown) =>
                this.logger.warn(
                    `post failed email to ${user.id} not queued: ${err}`
                )
            );
    }
}
