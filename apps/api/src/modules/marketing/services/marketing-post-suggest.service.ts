import { ENUM_AI_USAGE_STATUS_CODE_ERROR } from '@app/app/enums/ai-usage.status-code.enum';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { ENUM_ACCOUNT_STATUS } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { AiDecisionService } from '@app/modules/agent-builder/services/ai-decision.service';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    HttpStatus,
    NotFoundException,
    Optional,
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { DateTime } from 'luxon';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from 'src/app/ai-usage-meter.interface';
import {
    MARKETING_POST_ACCOUNT_PLATFORM,
    MARKETING_POST_PLATFORM_LIMIT,
    MARKETING_POST_QUEUE,
    MARKETING_POST_SUGGEST_DEFAULT,
    MARKETING_POST_SUGGEST_HOUR,
    MARKETING_POST_SUGGEST_WEEKDAY,
    MARKETING_POST_SUGGEST_KNOWLEDGE_ITEMS,
    MARKETING_POST_SUGGEST_OFFERS,
    MARKETING_POST_SUGGEST_QUESTIONS,
    MARKETING_POST_SUGGEST_SNIPPET,
    MARKETING_POST_TASK_PREFIX,
    MARKETING_POST_WRITE_TIMEOUT_MS,
} from '../constants/marketing-post.constant';
import { MarketingPostSuggestSettingsRequestDto } from '../dtos/request/marketing-post.suggest-settings.request.dto';
import { MarketingPostSuggestSettingsResponseDto } from '../dtos/response/marketing-post.suggest-settings.response.dto';
import {
    ENUM_MARKETING_POST_PROCESS,
    ENUM_MARKETING_POST_SUGGEST_SOURCE as SRC,
} from '../enums/marketing-post.enum';
import {
    IMarketingPostSuggestContext,
    IMarketingPostSuggestSettings,
} from '../interfaces/marketing-post.interface';
import { MarketingPostEntity } from '../repository/entities/marketing-post.entity';
import { MarketingPostRepository } from '../repository/repositories/marketing-post.repository';
import { MarketingSettingsRepository } from '../repository/repositories/marketing-settings.repository';
import {
    missingPillar,
    parseSuggestions,
    suggestPrompt,
    occasionSlot,
    suggestSlots,
    upcomingShoppingDays,
} from '../utils/marketing-post-suggest.util';
import { ENUM_MARKETING_PROFILE_SOURCE } from '../enums/marketing-profile.enum';
import { marketingProfilePrompt } from '../utils/marketing-profile.util';
import { MarketingPostService } from './marketing-post.service';
import { MarketingProfileService } from './marketing-profile.service';
import { MARKETING_PROFILE_PILLAR_DAYS } from '../constants/marketing-profile.constant';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Gợi ý: each Monday the bot writes the week's posts from the shop's own
 * material. They wait in the Gợi ý tab; nothing goes out until approved.
 */
@Injectable()
export class MarketingPostSuggestService {
    private readonly logger = new Logger(MarketingPostSuggestService.name);

    constructor(
        private readonly settingsRepository: MarketingSettingsRepository,
        private readonly postRepository: MarketingPostRepository,
        private readonly postService: MarketingPostService,
        private readonly profileService: MarketingProfileService,
        private readonly accountRepository: AccountRepository,
        private readonly ai: AiDecisionService,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly configService: ConfigService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    async getSettings(
        workspaceId: string
    ): Promise<MarketingPostSuggestSettingsResponseDto> {
        const saved = await this.settingsRepository.findOne({
            workspace: { id: workspaceId },
        });
        return this.map(saved?.postSuggest ?? MARKETING_POST_SUGGEST_DEFAULT);
    }

    /** Cài đặt gợi ý. Turning it on writes this week's suggestions right away. */
    async updateSettings(
        workspaceId: string,
        dto: MarketingPostSuggestSettingsRequestDto
    ): Promise<MarketingPostSuggestSettingsResponseDto> {
        const accounts = await this.checkAccounts(workspaceId, dto.accountIds);
        if (dto.enabled && !accounts.some(a => this.takesText(a))) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'marketingPost.error.suggestNoTextAccount',
            });
        }

        const saved = await this.settingsRepository.findOne({
            workspace: { id: workspaceId },
        });
        const wasOn = !!saved?.postSuggest?.enabled;
        const next: IMarketingPostSuggestSettings = {
            enabled: dto.enabled,
            perWeek: dto.perWeek,
            time: dto.time,
            days: [...new Set(dto.days)].sort((a, b) => a - b),
            accountIds: [...new Set(dto.accountIds)],
            sources: [...new Set(dto.sources)],
            avoid: dto.avoid?.trim() || null,
            lastWeek: saved?.postSuggest?.lastWeek,
        };

        if (saved) {
            saved.postSuggest = next;
            await this.settingsRepository.save(saved);
        } else {
            await this.settingsRepository.create({
                workspace: this.settingsRepository
                    .getEntityManager()
                    .getReference(WorkspaceEntity, workspaceId),
                postSuggest: next,
            });
        }

        // The settings are saved either way; a queue hiccup only delays the
        // first suggestions to the next hourly run, which finds them missing.
        if (next.enabled && !wasOn) {
            await this.enqueue(workspaceId, `now-${Date.now()}`).catch(
                (err: unknown) =>
                    this.logger.warn(
                        `post suggestions for ${workspaceId} not queued: ${err}`
                    )
            );
        }
        return this.map(next);
    }

    /**
     * Hourly cron: from Monday's suggestion hour on, one task per workspace
     * that has Gợi ý on and no suggestions for this week yet. A missed hour
     * (deploy, restart) is caught up by the next one. The task name holds the
     * week, so a task still waiting in the queue is not added twice.
     */
    async enqueueWeekly(now: Date = new Date()): Promise<void> {
        const local = DateTime.fromJSDate(now, { zone: this.timeZone() });
        if (
            local.weekday === MARKETING_POST_SUGGEST_WEEKDAY &&
            local.hour < MARKETING_POST_SUGGEST_HOUR
        ) {
            return;
        }
        const week = local.startOf('week').toISODate();
        const workspaceIds =
            await this.settingsRepository.findPostSuggestDue(week);
        for (const workspaceId of workspaceIds) {
            await this.enqueue(workspaceId, week).catch((err: unknown) =>
                this.logger.warn(
                    `post suggestions for ${workspaceId} not queued: ${err}`
                )
            );
        }
    }

    /** The task: write this week's suggestions for one workspace. */
    async suggest(
        workspaceId: string,
        now: Date = new Date()
    ): Promise<number> {
        const saved = await this.settingsRepository.findOne(
            { workspace: { id: workspaceId } },
            { populate: ['workspace'] }
        );
        const settings = saved?.postSuggest;
        if (!settings?.enabled) return 0;

        // Marked first: whatever this run writes, the hourly cron leaves the
        // week alone, and a failed run is retried by its own task.
        const week = DateTime.fromJSDate(now, { zone: this.timeZone() })
            .startOf('week')
            .toISODate();
        if (settings.lastWeek !== week) {
            saved.postSuggest = { ...settings, lastWeek: week };
            await this.settingsRepository.save(saved);
        }

        const slots = suggestSlots(settings, now, this.timeZone());
        const accounts = await this.textOnlyAccounts(workspaceId, settings);
        if (!slots.length || !accounts.length) return 0;

        const budget = (await this.meter?.check(workspaceId)) ?? {
            allowed: true,
        };
        if (!budget.allowed) return 0;

        const { ctx, factsSaved } = await this.context(
            workspaceId,
            saved.workspace.name,
            settings.sources,
            now
        );
        // The shortest limit among the chosen channels (Threads: 500), so a
        // suggestion can be approved as written.
        const maxText = Math.min(
            ...accounts.map(
                a =>
                    MARKETING_POST_PLATFORM_LIMIT[
                        MARKETING_POST_ACCOUNT_PLATFORM[a.type]
                    ].maxText
            )
        );
        const { instructions, state } = suggestPrompt(
            ctx,
            slots.length,
            settings.sources,
            // Không nhắc đến now lives in the profile (its block says it); the
            // old setting stays in force until the shop first saves those facts.
            factsSaved ? null : settings.avoid,
            maxText
        );
        if (!state) return 0;

        const written = await this.write(workspaceId, instructions, state);
        const suggestions = parseSuggestions(
            written.text,
            slots.length,
            maxText,
            ctx.pillars
        );
        if (!suggestions.length) {
            this.logger.warn(`no post suggestions parsed for ${workspaceId}`);
            return 0;
        }

        await this.postRepository.deleteSuggestions(workspaceId);
        for (const [i, suggestion] of suggestions.entries()) {
            await this.postService.createSuggestion(
                workspaceId,
                { ...suggestion, scheduledAt: slots[i] },
                accounts
            );
        }
        return suggestions.length;
    }

    /**
     * Nhờ AI viết bài on a Dịp sắp tới date: one suggestion for that day,
     * to the accounts Cài đặt gợi ý posts to, waiting in Gợi ý like the
     * weekly ones. The week's other suggestions stay.
     */
    async writeForOccasion(
        workspaceId: string,
        shopName: string,
        occasion: { date: string; name: string },
        now: Date = new Date()
    ): Promise<MarketingPostEntity> {
        const saved = await this.settingsRepository.findOne({
            workspace: { id: workspaceId },
        });
        const settings = saved?.postSuggest ?? MARKETING_POST_SUGGEST_DEFAULT;
        const accounts = await this.textOnlyAccounts(workspaceId, settings);
        if (!accounts.length) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'marketingPost.error.occasionNoAccounts',
            });
        }
        const scheduledAt = occasionSlot(
            occasion.date,
            settings.time,
            now,
            this.timeZone()
        );
        if (!scheduledAt) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'marketingPost.error.occasionPast',
            });
        }
        const budget = (await this.meter?.check(workspaceId)) ?? {
            allowed: true,
        };
        if (!budget.allowed) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_AI_USAGE_STATUS_CODE_ERROR.QUOTA_EXHAUSTED,
                message: 'tokenUsage.error.quotaExhausted',
                errors: { reason: budget.reason },
            });
        }

        const { ctx, factsSaved } = await this.context(
            workspaceId,
            shopName,
            settings.sources,
            now
        );
        const [, month, day] = occasion.date.split('-').map(Number);
        const label = `${occasion.name} (${day}/${month})`;
        const maxText = Math.min(
            ...accounts.map(
                a =>
                    MARKETING_POST_PLATFORM_LIMIT[
                        MARKETING_POST_ACCOUNT_PLATFORM[a.type]
                    ].maxText
            )
        );
        const { instructions, state } = suggestPrompt(
            { ...ctx, shoppingDays: [label], occasion: label },
            1,
            [...new Set([...settings.sources, SRC.HOLIDAYS])],
            factsSaved ? null : settings.avoid,
            maxText
        );
        const written = await this.write(workspaceId, instructions, state);
        const [suggestion] = parseSuggestions(
            written.text,
            1,
            maxText,
            ctx.pillars
        );
        if (!suggestion) {
            throw new ServiceUnavailableException({
                statusCode: HttpStatus.SERVICE_UNAVAILABLE,
                message: 'marketingPost.error.occasionFailed',
            });
        }
        return this.postService.createSuggestion(
            workspaceId,
            {
                ...suggestion,
                scheduledAt,
            },
            accounts
        );
    }

    /** One AI call for Gợi ý, its tokens metered to the workspace. */
    private async write(
        workspaceId: string,
        instructions: string,
        state: string
    ) {
        const written = await this.ai.write(
            instructions,
            state,
            MARKETING_POST_WRITE_TIMEOUT_MS
        );
        if (written.usage) {
            await this.meter
                ?.record({
                    workspaceId,
                    usage: written.usage,
                    source: ENUM_AI_USAGE_SOURCE.MARKETING_DRAFT,
                    model: written.model,
                })
                .catch((err: unknown) =>
                    this.logger.warn(
                        `post suggestion usage not recorded: ${err}`
                    )
                );
        }
        return written;
    }

    private async context(
        workspaceId: string,
        shopName: string,
        sources: SRC[],
        now: Date
    ): Promise<{
        ctx: IMarketingPostSuggestContext;
        factsSaved: boolean;
    }> {
        const on = (s: SRC) => sources.includes(s);
        const [profile, posts, knowledge, offers, questions] =
            await Promise.all([
                this.profileService.read(workspaceId),
                this.postRepository.countByPillar(
                    workspaceId,
                    new Date(
                        now.getTime() - MARKETING_PROFILE_PILLAR_DAYS * DAY_MS
                    )
                ),
                on(SRC.KNOWLEDGE)
                    ? this.postRepository.suggestKnowledge(
                          workspaceId,
                          MARKETING_POST_SUGGEST_KNOWLEDGE_ITEMS,
                          MARKETING_POST_SUGGEST_SNIPPET
                      )
                    : [],
                on(SRC.OFFERS)
                    ? this.postRepository.suggestOffers(
                          workspaceId,
                          new Date(now.getTime() - 30 * DAY_MS),
                          MARKETING_POST_SUGGEST_OFFERS,
                          MARKETING_POST_SUGGEST_SNIPPET
                      )
                    : [],
                on(SRC.QUESTIONS)
                    ? this.postRepository.suggestQuestions(
                          workspaceId,
                          new Date(now.getTime() - 7 * DAY_MS),
                          MARKETING_POST_SUGGEST_QUESTIONS
                      )
                    : [],
            ]);
        const pillars = profile.pillars.filter(
            p => p.source !== ENUM_MARKETING_PROFILE_SOURCE.AI
        );
        const ctx: IMarketingPostSuggestContext = {
            shopName,
            knowledge,
            offers,
            questions,
            shoppingDays: on(SRC.HOLIDAYS)
                ? upcomingShoppingDays(now, this.timeZone(), profile.shopDates)
                : [],
            profile: marketingProfilePrompt(profile),
            pillars: pillars.map(p => p.name),
            missingPillar: missingPillar(pillars, posts),
        };
        return { ctx, factsSaved: profile.facts != null };
    }

    /**
     * "Đăng lên", narrowed to accounts a text post can go to today. A
     * suggestion has no picture yet, so Instagram waits for the shop's edit.
     */
    private async textOnlyAccounts(
        workspaceId: string,
        settings: IMarketingPostSuggestSettings
    ): Promise<AccountEntity[]> {
        if (!settings.accountIds.length) return [];
        const accounts = await this.accountRepository.find<AccountEntity>({
            id: { $in: settings.accountIds },
            workspace: { id: workspaceId },
            status: ENUM_ACCOUNT_STATUS.ACTIVE,
        });
        return accounts.filter(account => this.takesText(account));
    }

    /** A post with no picture can go to this account. */
    private takesText(account: AccountEntity): boolean {
        const platform = MARKETING_POST_ACCOUNT_PLATFORM[account.type];
        return (
            !!platform && !MARKETING_POST_PLATFORM_LIMIT[platform].needsImage
        );
    }

    private async checkAccounts(
        workspaceId: string,
        accountIds: string[]
    ): Promise<AccountEntity[]> {
        if (!accountIds.length) return [];
        const accounts = await this.accountRepository.find<AccountEntity>({
            id: { $in: accountIds },
            workspace: { id: workspaceId },
        });
        if (accounts.length !== new Set(accountIds).size) {
            throw new NotFoundException({
                statusCode: 404,
                message: 'marketingPost.error.accountNotFound',
            });
        }
        if (accounts.some(a => !MARKETING_POST_ACCOUNT_PLATFORM[a.type])) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'marketingPost.error.accountUnsupported',
            });
        }
        return accounts;
    }

    private async enqueue(workspaceId: string, key: string): Promise<void> {
        await this.cloudTasksClient.enqueue(
            MARKETING_POST_QUEUE,
            ENUM_MARKETING_POST_PROCESS.SUGGEST,
            { workspaceId },
            {
                taskName: `${MARKETING_POST_TASK_PREFIX}suggest-${workspaceId}-${key}`,
            }
        );
    }

    private timeZone(): string {
        return this.configService.get<string>('app.timezone');
    }

    private map(
        settings: IMarketingPostSuggestSettings
    ): MarketingPostSuggestSettingsResponseDto {
        return plainToInstance(
            MarketingPostSuggestSettingsResponseDto,
            settings,
            {
                excludeExtraneousValues: true,
            }
        );
    }
}
