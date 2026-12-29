import { ENUM_ACCOUNT_STATUS } from '@app/modules/account/enums/account.enum';
import {
    Inject,
    Injectable,
    Logger,
    ServiceUnavailableException,
} from '@nestjs/common';
import {
    MARKETING_POST_ACCOUNT_PLATFORM,
    MARKETING_POST_PUBLISHERS,
} from '../constants/marketing-post.constant';
import {
    ENUM_MARKETING_POST_ERROR as E,
    ENUM_MARKETING_POST_STATUS as S,
    ENUM_MARKETING_POST_TARGET_STATUS as T,
} from '../enums/marketing-post.enum';
import { IMarketingPostPublisher } from '../interfaces/marketing-post.interface';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { MarketingPostTargetEntity } from '../repository/entities/marketing-post-target.entity';
import { MarketingPostRepository } from '../repository/repositories/marketing-post.repository';
import { MarketingPostPublishError } from '../utils/marketing-post-publish-error.util';
import { MarketingPostNoticeService } from './marketing-post-notice.service';

const ERROR_MAX_LENGTH = 500;

/** The Cloud Tasks side of Bài đăng: posts a due post to each of its accounts. */
@Injectable()
export class MarketingPostPublishService {
    private readonly logger = new Logger(MarketingPostPublishService.name);

    constructor(
        private readonly postRepository: MarketingPostRepository,
        @Inject(MARKETING_POST_PUBLISHERS)
        private readonly publishers: IMarketingPostPublisher[],
        private readonly noticeService: MarketingPostNoticeService
    ) {}

    async publish(postId: string): Promise<void> {
        const now = new Date();
        if (!(await this.postRepository.claimPublish(postId, now))) {
            const current = await this.postRepository.findOne({ id: postId });
            // Another run holds it: fail this delivery so Cloud Tasks retries
            // and can take over once that run's claim goes stale.
            if (current?.status === S.PUBLISHING) {
                throw new ServiceUnavailableException({
                    statusCode: 503,
                    message: 'marketingPost.error.publishing',
                });
            }
            return;
        }
        const post = await this.postRepository.findOne(
            { id: postId },
            {
                populate: [
                    'targets',
                    'targets.account',
                    'targets.account.chatbot',
                ],
            }
        );
        if (!post) return;

        try {
            for (const target of post.targets.getItems()) {
                if (target.status !== T.PENDING) continue;
                await this.publishTarget(post, target, now);
                // Saved per account, so a run cut short never posts twice.
                await this.postRepository.save(post);
            }
        } catch (err: unknown) {
            // Left PUBLISHING, the post could not be edited, deleted or
            // retried: hand it to Thử lại instead. If even this save fails,
            // the task's retry takes over the stale claim.
            this.logger.error(
                `marketing post ${post.id} publish stopped: ${err}`
            );
            for (const target of post.targets.getItems()) {
                if (target.status === T.PENDING) {
                    this.fail(target, 'Posting stopped. Try again.', E.FAILED);
                }
            }
        }
        const failed = post.targets.getItems().some(t => t.status === T.FAILED);
        Object.assign(post, {
            status: failed ? S.FAILED : S.PUBLISHED,
            publishedAt: now,
        });
        await this.postRepository.save(post);
        if (failed) await this.noticeService.failed(post);
    }

    private async publishTarget(
        post: MarketingPostEntity,
        target: MarketingPostTargetEntity,
        now: Date
    ): Promise<void> {
        const { account } = target;
        const platform = MARKETING_POST_ACCOUNT_PLATFORM[account.type];
        const publisher = this.publishers.find(p => p.platform === platform);
        if (!platform || !publisher) {
            return this.fail(
                target,
                'Posting to this channel is not available yet.',
                E.FAILED
            );
        }
        if (account.status !== ENUM_ACCOUNT_STATUS.ACTIVE) {
            return this.fail(
                target,
                'This account is not connected. Connect it again in Kênh.',
                E.NOT_CONNECTED
            );
        }
        try {
            const published = await publisher.publish(account, {
                text: post.variants[platform] ?? post.text,
                imageUrls: post.imageUrls,
            });
            Object.assign(target, {
                status: T.PUBLISHED,
                remoteId: published.remoteId,
                permalink: published.permalink ?? null,
                publishedAt: now,
                error: null,
                errorCode: null,
            });
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.warn(
                `marketing post ${post.id} to account ${account.id} failed: ${message}`
            );
            this.fail(
                target,
                message,
                err instanceof MarketingPostPublishError ? err.code : E.FAILED
            );
        }
    }

    private fail(
        target: MarketingPostTargetEntity,
        error: string,
        errorCode: E
    ): void {
        Object.assign(target, {
            status: T.FAILED,
            error: error.slice(0, ERROR_MAX_LENGTH),
            errorCode,
        });
    }
}
