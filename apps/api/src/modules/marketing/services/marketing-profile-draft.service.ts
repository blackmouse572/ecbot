import { ENUM_AI_USAGE_STATUS_CODE_ERROR } from '@app/app/enums/ai-usage.status-code.enum';
import { HelperEgressService } from '@app/common/helper/services/helper.egress.service';
import { MessageService } from '@app/common/message/services/message.service';
import { AiDecisionService } from '@app/modules/agent-builder/services/ai-decision.service';
import { NotificationType } from '@app/modules/notification/enums/notification.enum';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import {
    ConflictException,
    Inject,
    Injectable,
    Logger,
    Optional,
    UnprocessableEntityException,
} from '@nestjs/common';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from 'src/app/ai-usage-meter.interface';
import {
    MARKETING_POST_QUEUE,
    MARKETING_POST_TASK_PREFIX,
    MARKETING_POST_WRITE_TIMEOUT_MS,
} from '../constants/marketing-post.constant';
import { MARKETING_PROFILE_DRAFT as D } from '../constants/marketing-profile.constant';
import { MarketingProfileDraftRequestDto } from '../dtos/request/marketing-profile.draft.request.dto';
import { MarketingProfileGetResponseDto } from '../dtos/response/marketing-profile.get.response.dto';
import { ENUM_MARKETING_POST_PROCESS } from '../enums/marketing-post.enum';
import {
    ENUM_MARKETING_PROFILE_DRAFT_STATUS as STATUS,
    ENUM_MARKETING_PROFILE_SOURCE,
} from '../enums/marketing-profile.enum';
import {
    IMarketingProfileDraft,
    IMarketingProfileDraftResult,
    IMarketingProfileVoice,
} from '../interfaces/marketing-profile.interface';
import { MarketingProfileEntity } from '../repository/entities/marketing-profile.entity';
import { MarketingPostRepository } from '../repository/repositories/marketing-post.repository';
import { MarketingProfileRepository } from '../repository/repositories/marketing-profile.repository';
import {
    draftPrompt,
    pageText,
    parseDraft,
} from '../utils/marketing-profile-draft.util';
import { MarketingProfileService } from './marketing-profile.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const AI = ENUM_MARKETING_PROFILE_SOURCE.AI;
const EMPTY_VOICE: IMarketingProfileVoice = {
    personality: [],
    formality: null,
    addressSelf: null,
    addressCustomer: null,
    emoji: false,
    use: [],
    avoid: [],
    right: null,
    wrong: null,
    samples: [],
};

/**
 * AI soạn hồ sơ (K0): on the shop's word, one AI call reads its web page,
 * competitors' pages and what it already has in ecbot, and fills the empty
 * parts of the profile, tagged AI đoán. What the shop wrote is never touched.
 */
@Injectable()
export class MarketingProfileDraftService {
    private readonly logger = new Logger(MarketingProfileDraftService.name);

    constructor(
        private readonly profileRepository: MarketingProfileRepository,
        private readonly postRepository: MarketingPostRepository,
        private readonly profileService: MarketingProfileService,
        private readonly ai: AiDecisionService,
        private readonly cloudTasksClient: CloudTasksQueueClient,
        private readonly egress: HelperEgressService,
        private readonly notificationService: NotificationService,
        private readonly messageService: MessageService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    /** Starts a run in the background; the page follows it on the profile. */
    async start(
        workspace: WorkspaceEntity,
        userId: string,
        dto: MarketingProfileDraftRequestDto,
        now: Date = new Date()
    ): Promise<MarketingProfileGetResponseDto> {
        const saved = await this.find(workspace.id);
        const running = saved?.draft;
        if (
            running?.status === STATUS.RUNNING &&
            now.getTime() - new Date(running.startedAt).getTime() < D.staleMs
        ) {
            throw new ConflictException({
                statusCode: 409,
                message: 'marketingProfile.error.draftRunning',
            });
        }
        const budget = (await this.meter?.check(workspace.id)) ?? {
            allowed: true,
        };
        if (!budget.allowed) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_AI_USAGE_STATUS_CODE_ERROR.QUOTA_EXHAUSTED,
                message: 'tokenUsage.error.quotaExhausted',
                errors: { reason: budget.reason },
            });
        }

        const draft: IMarketingProfileDraft = {
            status: STATUS.RUNNING,
            startedAt: now,
            finishedAt: null,
            by: userId,
            shopName: workspace.name,
            slug: workspace.slug,
            website: dto.website || null,
            competitors: [...new Set(dto.competitors ?? [])],
            filled: null,
        };
        const last = saved?.draft ?? null;
        const entity = await this.save(workspace.id, saved, { draft });
        try {
            await this.cloudTasksClient.enqueue(
                MARKETING_POST_QUEUE,
                ENUM_MARKETING_POST_PROCESS.PROFILE_DRAFT,
                { workspaceId: workspace.id },
                {
                    taskName: `${MARKETING_POST_TASK_PREFIX}profile-draft-${workspace.id}-${now.getTime()}`,
                }
            );
        } catch (error: unknown) {
            // Not queued: put the last result back so the page doesn't wait
            // 15 minutes on a run that never started.
            await this.save(workspace.id, entity, { draft: last });
            throw error;
        }
        return this.profileService.get(workspace.id);
    }

    /** The background half: read, write, merge, tell the member. */
    async run(workspaceId: string, now: Date = new Date()): Promise<void> {
        const saved = await this.find(workspaceId);
        const draft = saved?.draft;
        if (!saved || draft?.status !== STATUS.RUNNING) return;

        try {
            const result = await this.write(workspaceId, draft, now);
            // With no saved voice the writers use the agent's; the AI's words
            // are kept on top of it.
            const { voice } = await this.profileService.read(workspaceId);
            const filled = this.merge(saved, voice, draft, result, now);
            saved.draft = {
                ...draft,
                status: STATUS.DONE,
                finishedAt: new Date(),
                filled,
            };
            await this.profileRepository.save(saved);
            await this.notify(draft, true);
        } catch (err: unknown) {
            this.logger.warn(`profile draft failed for ${workspaceId}: ${err}`);
            saved.draft = {
                ...draft,
                status: STATUS.FAILED,
                finishedAt: new Date(),
            };
            await this.profileRepository.save(saved);
            await this.notify(draft, false);
        }
    }

    private async write(
        workspaceId: string,
        draft: IMarketingProfileDraft,
        now: Date
    ): Promise<IMarketingProfileDraftResult> {
        const since = new Date(now.getTime() - 30 * DAY_MS);
        const [knowledge, questions, offers, posts, website, ...competitors] =
            await Promise.all([
                this.postRepository.suggestKnowledge(
                    workspaceId,
                    D.knowledge,
                    D.snippet
                ),
                this.postRepository.suggestQuestions(
                    workspaceId,
                    since,
                    D.questions
                ),
                this.postRepository.suggestOffers(
                    workspaceId,
                    since,
                    D.offers,
                    D.snippet
                ),
                this.postRepository.recentPublishedTexts(
                    workspaceId,
                    D.posts,
                    D.snippet
                ),
                draft.website ? this.page(draft.website) : null,
                ...draft.competitors.map(url => this.page(url)),
            ]);
        const { instructions, state } = draftPrompt({
            shopName: draft.shopName,
            website: website && { url: draft.website, text: website },
            knowledge: knowledge.map(k => `${k.title}: ${k.content}`),
            questions,
            offers: offers.map(o => `${o.name}: ${o.text}`),
            posts,
            competitors: draft.competitors
                .map((url, i) => ({ url, text: competitors[i] }))
                .filter(c => c.text),
        });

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
                    this.logger.warn(`profile draft usage not recorded: ${err}`)
                );
        }
        const result = parseDraft(written.text, draft.competitors);
        if (!result) throw new Error('the AI answer was not a profile');
        return result;
    }

    /** A page's text, or null when it can't be read (blocked, down, slow). */
    private async page(url: string): Promise<string | null> {
        try {
            const res = await this.egress.fetch(
                url,
                {
                    headers: { accept: 'text/html' },
                    signal: AbortSignal.timeout(D.pageTimeoutMs),
                },
                { maxBytes: D.pageBytes }
            );
            if (!res.ok) return null;
            return pageText(await res.text(), D.pageText) || null;
        } catch (err: unknown) {
            this.logger.warn(`profile draft could not read ${url}: ${err}`);
            return null;
        }
    }

    /** Fills only the empty parts; returns how many items the AI added. */
    private merge(
        saved: MarketingProfileEntity,
        voice: IMarketingProfileVoice | null,
        draft: IMarketingProfileDraft,
        result: IMarketingProfileDraftResult,
        now: Date
    ): NonNullable<IMarketingProfileDraft['filled']> {
        const filled = { messages: 0, pillars: 0, voice: 0, competitors: 0 };
        if (!saved.messages.length && result.messages.length) {
            saved.messages = result.messages.map(text => ({
                text,
                source: AI,
            }));
            filled.messages = result.messages.length;
        }
        if (!saved.pillars.length && result.pillars.length) {
            saved.pillars = result.pillars.map(p => ({ ...p, source: AI }));
            filled.pillars = result.pillars.length;
        }
        const base = saved.voice ?? voice ?? EMPTY_VOICE;
        const use = base.use.length ? base.use : result.use;
        const avoid = base.avoid.length ? base.avoid : result.avoid;
        filled.voice =
            (base.use.length ? 0 : use.length) +
            (base.avoid.length ? 0 : avoid.length);
        if (filled.voice) saved.voice = { ...base, use, avoid };
        const known = new Set(saved.competitors.map(c => c.url));
        const added = result.competitors
            .filter(c => !known.has(c.url))
            .map(c => ({ ...c, readAt: now, source: AI }));
        saved.competitors = [...saved.competitors, ...added];
        filled.competitors = added.length;
        if (draft.website && !saved.facts?.link) {
            saved.facts = {
                hotline: saved.facts?.hotline ?? null,
                address: saved.facts?.address ?? null,
                neverMention: saved.facts?.neverMention ?? null,
                link: draft.website,
            };
        }
        return filled;
    }

    private async notify(
        draft: IMarketingProfileDraft,
        done: boolean
    ): Promise<void> {
        const key = done ? 'draftDone' : 'draftFailed';
        await this.notificationService
            .create({
                title: this.messageService.setMessage(
                    `marketingProfile.notification.${key}.title`
                ),
                message: this.messageService.setMessage(
                    `marketingProfile.notification.${key}.message`
                ),
                type: done ? NotificationType.SUCCESS : NotificationType.ERROR,
                recipient: draft.by,
                metadata: {
                    actionUrl: `/${draft.slug}/marketing/posts?part=messages`,
                    actionText: this.messageService.setMessage(
                        'marketingProfile.notification.actionText'
                    ),
                },
            })
            .catch((err: unknown) =>
                this.logger.warn(`profile draft notice not sent: ${err}`)
            );
    }

    private find(workspaceId: string): Promise<MarketingProfileEntity | null> {
        return this.profileRepository.findOne({
            workspace: { id: workspaceId },
        });
    }

    private async save(
        workspaceId: string,
        saved: MarketingProfileEntity | null,
        parts: Partial<MarketingProfileEntity>
    ): Promise<MarketingProfileEntity> {
        if (saved) {
            Object.assign(saved, parts);
            return this.profileRepository.save(saved);
        }
        return this.profileRepository.create({
            workspace: this.profileRepository
                .getEntityManager()
                .getReference(WorkspaceEntity, workspaceId),
            ...parts,
        });
    }
}
