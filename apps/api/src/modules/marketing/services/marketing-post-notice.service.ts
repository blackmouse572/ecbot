import { MessageService } from '@app/common/message/services/message.service';
import { NotificationType } from '@app/modules/notification/enums/notification.enum';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import { WorkspaceMemberRepository } from '@app/modules/workspace/repository/repositories/workspace-member.repository';
import { Injectable, Logger } from '@nestjs/common';
import { ENUM_MARKETING_POST_TARGET_STATUS as T } from '../enums/marketing-post.enum';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { canSeeMarketing } from '../utils/marketing-post-readers.util';

/** Tells the team a post did not go out on some accounts. Never throws. */
@Injectable()
export class MarketingPostNoticeService {
    private readonly logger = new Logger(MarketingPostNoticeService.name);

    constructor(
        private readonly notificationService: NotificationService,
        private readonly workspaceMemberRepository: WorkspaceMemberRepository,
        private readonly messageService: MessageService
    ) {}

    async failed(post: MarketingPostEntity): Promise<void> {
        try {
            const accounts = post.targets
                .getItems()
                .filter(t => t.status === T.FAILED)
                .map(t => t.account.name)
                .join(', ');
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
                members.map(member =>
                    this.notificationService
                        .create({
                            title: this.messageService.setMessage(
                                'marketingPost.notification.failed.title'
                            ),
                            message: this.messageService.setMessage(
                                'marketingPost.notification.failed.message',
                                { properties: { accounts } }
                            ),
                            type: NotificationType.ERROR,
                            recipient: member.user.id,
                            metadata: {
                                actionUrl: `/${member.workspace.slug}/marketing/posts?view=list&tab=FAILED`,
                                actionText: this.messageService.setMessage(
                                    'marketingPost.notification.failed.actionText'
                                ),
                                data: { kind: 'post_failed', postId: post.id },
                            },
                        })
                        .catch((err: unknown) =>
                            this.logger.warn(
                                `post failed notice to ${member.user.id} not sent: ${err}`
                            )
                        )
                )
            );
        } catch (err: unknown) {
            this.logger.warn(
                `post failed notice for ${post.id} not sent: ${err}`
            );
        }
    }
}
