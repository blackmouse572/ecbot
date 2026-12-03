import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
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
        const post = await this.postRepository.create({
            workspace: { id: workspaceId },
            text: dto.text,
            imageUrls: dto.imageUrls,
            variants: dto.variants,
            status,
            scheduledAt,
            createdBy: { id: createdBy },
            targets: accounts.map(account => ({
                account,
                status: T.PENDING,
            })),
        } as unknown as Partial<MarketingPostEntity>);
        if (scheduledAt) await this.enqueue(post, scheduledAt);
        return post;
    }

    /** Only before it goes out: a draft, or a post still waiting for its time. */
    async update(
        id: string,
        workspaceId: string,
        dto: IMarketingPostSave,
        updatedBy: string
    ): Promise<MarketingPostEntity> {
        const post = await this.findOneOrFail(id, workspaceId);
        if (post.status !== S.DRAFT && post.status !== S.SCHEDULED) {
            throw new ConflictException({
                statusCode: 409,
                message: 'marketingPost.error.notEditable',
            });
        }
        const accounts = await this.accounts(workspaceId, dto);
        const { status, scheduledAt } = this.when(dto);
        await this.cancelTask(post);

        await this.targetRepository.deleteMany({ post: { id } });
        if (accounts.length) {
            await this.targetRepository.createMany(
                accounts.map(account => ({
                    post: { id },
                    account,
                    status: T.PENDING,
                })) as never[]
            );
        }
        Object.assign(post, {
            text: dto.text,
            imageUrls: dto.imageUrls,
            variants: dto.variants,
            status,
            scheduledAt,
            updatedBy: { id: updatedBy },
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
        await this.cancelTask(post);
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
            { status: T.PENDING, error: null }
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
            { ...options, populate: ['targets', 'targets.account'] }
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

    /** Named after the time, so moving a post never clashes with its old task. */
    private taskName(postId: string, at: Date): string {
        return `${MARKETING_POST_TASK_PREFIX}${postId}-${at.getTime()}`;
    }

    /** No task would ever post it, so it goes back to the drafts. */
    private async enqueue(post: MarketingPostEntity, at: Date): Promise<void> {
        try {
            await this.cloudTasksClient.enqueue(
                MARKETING_POST_QUEUE,
                ENUM_MARKETING_POST_PROCESS.PUBLISH,
                { postId: post.id },
                { taskName: this.taskName(post.id, at), scheduleTime: at }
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

    /** The task finds nothing due anyway, so a failed delete is only logged. */
    private async cancelTask(post: MarketingPostEntity): Promise<void> {
        if (post.status !== S.SCHEDULED || !post.scheduledAt) return;
        await this.cloudTasksClient
            .deleteTask(
                MARKETING_POST_QUEUE,
                this.taskName(post.id, post.scheduledAt)
            )
            .catch((err: unknown) =>
                this.logger.warn(
                    `marketing post ${post.id} task not deleted: ${err}`
                )
            );
    }
}
