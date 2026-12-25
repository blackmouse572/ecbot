import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { randomUUID } from 'crypto';
import { IDatabaseFindAllOptions } from 'src/common/database/interfaces/database.interface';
import {
    MARKETING_POST_ACCOUNT_PLATFORM,
    MARKETING_POST_PLATFORM_LIMIT,
    MARKETING_POST_QUEUE,
    MARKETING_POST_TASK_PREFIX,
} from '../constants/marketing-post.constant';
import {
    MarketingPostCountsResponseDto,
    MarketingPostGetResponseDto,
} from '../dtos/response/marketing-post.get.response.dto';
import {
    ENUM_MARKETING_POST_PROCESS,
    ENUM_MARKETING_POST_STATUS as S,
    ENUM_MARKETING_POST_SOURCE,
    ENUM_MARKETING_POST_TARGET_STATUS as T,
} from '../enums/marketing-post.enum';
import { IMarketingPostSave } from '../interfaces/marketing-post.interface';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { MarketingPostRepository } from '../repository/repositories/marketing-post.repository';
import { MarketingPostTargetRepository } from '../repository/repositories/marketing-post-target.repository';

/** Bài đăng: write a post once, send it to many accounts now or later. */
@Injectable()
export class MarketingPostService {
    private readonly logger = new Logger(MarketingPostService.name);

    constructor(
        private readonly postRepository: MarketingPostRepository,
        private readonly targetRepository: MarketingPostTargetRepository,
        private readonly accountRepository: AccountRepository,
        private readonly cloudTasksClient: CloudTasksQueueClient
    ) {}

    async create(
        workspaceId: string,
        dto: IMarketingPostSave,
        createdBy: string
    ): Promise<MarketingPostEntity> {
        const accounts = await this.accounts(workspaceId, dto);
        const { status, scheduledAt } = this.when(dto);
        const em = this.postRepository.getEntityManager();
        const post = await this.postRepository.create({
            workspace: em.getReference(WorkspaceEntity, workspaceId),
            text: dto.text,
            imageUrls: dto.imageUrls,
            variants: dto.variants,
            status,
            scheduledAt,
            createdBy: em.getReference(UserEntity, createdBy),
        });
        await this.createTargets(post, accounts);
        if (scheduledAt) await this.enqueue(post, scheduledAt);
        return post;
    }

    /**
     * Gợi ý: the bot's post, waiting for the shop. Nothing is queued: it goes
     * out only once the shop approves it (an edit to SCHEDULED).
     */
    async createSuggestion(
        workspaceId: string,
        suggestion: {
            text: string;
            reason: string;
            pillar?: string | null;
            scheduledAt: Date;
        },
        accounts: AccountEntity[]
    ): Promise<MarketingPostEntity> {
        const em = this.postRepository.getEntityManager();
        const post = await this.postRepository.create({
            workspace: em.getReference(WorkspaceEntity, workspaceId),
            text: suggestion.text,
            reason: suggestion.reason || null,
            pillar: suggestion.pillar ?? null,
            status: S.SUGGESTED,
            source: ENUM_MARKETING_POST_SOURCE.SUGGESTION,
            scheduledAt: suggestion.scheduledAt,
        });
        await this.createTargets(post, accounts);
        return post;
    }

    /**
     * Only before it goes out: a suggestion, a draft, or a post still waiting
     * for its time. Approving a suggestion is this edit, to SCHEDULED.
     */
    async update(
        id: string,
        workspaceId: string,
        dto: IMarketingPostSave,
        updatedBy: string
    ): Promise<MarketingPostEntity> {
        const post = await this.findOneOrFail(id, workspaceId);
        if (![S.SUGGESTED, S.DRAFT, S.SCHEDULED].includes(post.status)) {
            throw new ConflictException({
                statusCode: 409,
                message: 'marketingPost.error.notEditable',
            });
        }
        // After a partial Thử lại some accounts already have the post: an edit
        // would post it there twice and lose their links.
        const published = await this.targetRepository.getTotal({
            post: { id },
            status: T.PUBLISHED,
        });
        if (published) {
            throw new ConflictException({
                statusCode: 409,
                message: 'marketingPost.error.notEditable',
            });
        }
        const accounts = await this.accounts(workspaceId, dto);
        const { status, scheduledAt } = this.when(dto);

        await this.targetRepository.deleteMany({ post: { id } });
        await this.createTargets(post, accounts);
        Object.assign(post, {
            text: dto.text,
            imageUrls: dto.imageUrls,
            variants: dto.variants,
            status,
            scheduledAt,
            updatedBy: this.postRepository
                .getEntityManager()
                .getReference(UserEntity, updatedBy),
        });
        await this.postRepository.save(post);
        if (scheduledAt) await this.enqueue(post, scheduledAt);
        return post;
    }

    /** Takes it off the list; a post already on a channel stays there. */
    async remove(id: string, workspaceId: string): Promise<void> {
        const post = await this.findOneOrFail(id, workspaceId);
        if (post.status === S.PUBLISHING) {
            throw new ConflictException({
                statusCode: 409,
                message: 'marketingPost.error.publishing',
            });
        }
        await this.postRepository.delete({ id: post.id });
    }

    /** Thử lại: the accounts that failed get the post again, now. */
    async retry(id: string, workspaceId: string): Promise<MarketingPostEntity> {
        const post = await this.findOneOrFail(id, workspaceId);
        if (post.status !== S.FAILED) {
            throw new ConflictException({
                statusCode: 409,
                message: 'marketingPost.error.notFailed',
            });
        }
        await this.targetRepository.updateRaw(
            { post: { id: post.id }, status: T.FAILED },
            { status: T.PENDING, error: null, errorCode: null }
        );
        const now = new Date();
        Object.assign(post, { status: S.SCHEDULED, scheduledAt: now });
        await this.postRepository.save(post);
        await this.enqueue(post, now);
        return post;
    }

    async findOneOrFail(
        id: string,
        workspaceId: string
    ): Promise<MarketingPostEntity> {
        const post = await this.postRepository.findOne({
            id,
            workspace: workspaceId,
        });
        if (!post) {
            throw new NotFoundException({
                statusCode: 404,
                message: 'marketingPost.error.notFound',
            });
        }
        return post;
    }

    findAll(
        workspaceId: string,
        find: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<MarketingPostEntity[]> {
        return this.postRepository.find(
            { ...find, workspace: workspaceId },
            {
                ...options,
                populate: ['targets', 'targets.account', 'createdBy'],
            }
        );
    }

    getTotal(workspaceId: string, find: Record<string, any>): Promise<number> {
        return this.postRepository.getTotal({
            ...find,
            workspace: workspaceId,
        });
    }

    async counts(workspaceId: string): Promise<MarketingPostCountsResponseDto> {
        const byStatus = await this.postRepository.countByStatus(workspaceId);
        const counts = Object.fromEntries(
            Object.values(S).map(s => [s, byStatus[s] ?? 0])
        );
        return plainToInstance(MarketingPostCountsResponseDto, counts, {
            excludeExtraneousValues: true,
        });
    }

    async mapGet(
        post: MarketingPostEntity
    ): Promise<MarketingPostGetResponseDto> {
        await this.postRepository.populate(post, [
            'targets',
            'targets.account',
            'createdBy',
        ]);
        return this.toDto(post);
    }

    mapList(posts: MarketingPostEntity[]): MarketingPostGetResponseDto[] {
        return posts.map(post => this.toDto(post));
    }

    private toDto(post: MarketingPostEntity): MarketingPostGetResponseDto {
        return plainToInstance(
            MarketingPostGetResponseDto,
            {
                ...post,
                createdById: post.createdBy?.id ?? null,
                targets: post.targets.getItems().map(t => ({
                    ...t,
                    accountId: t.account.id,
                    accountName: t.account.name,
                    accountType: t.account.type,
                    accountAvatar: t.account.avatar ?? null,
                })),
            },
            { excludeExtraneousValues: true }
        );
    }

    /** The shop's accounts the post goes to, each on a channel we post to. */
    private async accounts(
        workspaceId: string,
        dto: IMarketingPostSave
    ): Promise<AccountEntity[]> {
        if (!dto.accountIds.length) {
            if (dto.draft) return [];
            throw new BadRequestException({
                statusCode: 400,
                message: 'marketingPost.error.noAccounts',
            });
        }
        const accounts = await this.accountRepository.find({
            id: { $in: dto.accountIds },
            workspace: { id: workspaceId },
        });
        if (accounts.length !== new Set(dto.accountIds).size) {
            throw new NotFoundException({
                statusCode: 404,
                message: 'marketingPost.error.accountNotFound',
            });
        }
        for (const account of accounts) {
            const platform = MARKETING_POST_ACCOUNT_PLATFORM[account.type];
            if (!platform) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: 'marketingPost.error.accountUnsupported',
                });
            }
            if (
                MARKETING_POST_PLATFORM_LIMIT[platform].needsImage &&
                !dto.imageUrls.length
            ) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: 'marketingPost.error.imageRequired',
                });
            }
            if (
                !dto.variants[platform] &&
                dto.text.length >
                    MARKETING_POST_PLATFORM_LIMIT[platform].maxText
            ) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: 'marketingPost.error.textTooLong',
                    errors: { platform },
                });
            }
        }
        return accounts;
    }

    private when(dto: IMarketingPostSave): {
        status: S;
        scheduledAt: Date | null;
    } {
        if (dto.draft) return { status: S.DRAFT, scheduledAt: null };
        const now = new Date();
        if (dto.publishAt && dto.publishAt.getTime() < now.getTime() - 60_000) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'marketingPost.error.timeInPast',
            });
        }
        return { status: S.SCHEDULED, scheduledAt: dto.publishAt ?? now };
    }

    private async createTargets(
        post: MarketingPostEntity,
        accounts: AccountEntity[]
    ): Promise<void> {
        if (!accounts.length) return;
        await this.targetRepository.createMany(
            accounts.map(account => ({ post, account, status: T.PENDING }))
        );
    }

    /**
     * Each task gets a fresh name (Cloud Tasks keeps a used name for up to a
     * day, so re-using one would silently drop the new task) and old tasks are
     * not cancelled. A task
     * for an old time, a draft or a deleted post finds nothing due when it
     * runs (claimPublish). If queueing fails, nothing would ever post it, so
     * the post goes back to the drafts.
     */
    private async enqueue(post: MarketingPostEntity, at: Date): Promise<void> {
        try {
            await this.cloudTasksClient.enqueue(
                MARKETING_POST_QUEUE,
                ENUM_MARKETING_POST_PROCESS.PUBLISH,
                { postId: post.id },
                {
                    taskName: `${MARKETING_POST_TASK_PREFIX}${post.id}-${randomUUID()}`,
                    scheduleTime: at,
                }
            );
        } catch (err: unknown) {
            this.logger.warn(`marketing post ${post.id} not queued: ${err}`);
            Object.assign(post, { status: S.DRAFT, scheduledAt: null });
            await this.postRepository.save(post);
            throw new ServiceUnavailableException({
                statusCode: 503,
                message: 'marketingPost.error.notQueued',
            });
        }
    }
}
