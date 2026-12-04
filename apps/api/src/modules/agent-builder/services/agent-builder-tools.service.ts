import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    GOALS,
    buildToolQuestions,
    buildToolReasonsAsk,
    namedToolkits,
    pickTools,
    readToolReasons,
    recommendTools,
    toolCandidates,
    toolState,
    type GoalId,
    type ToolSuggestInput,
    type ToolkitSummary,
} from '@repo/agent-blueprint';
import { Cache } from 'cache-manager';
import { createHash } from 'crypto';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from 'src/app/ai-usage-meter.interface';
import { TokenUsageDelta } from 'src/modules/chatbot/interfaces/token-usage-wire.interface';
import { ComposioCatalogService } from 'src/modules/tool/services/composio-catalog.service';
import { EcchoCatalogService } from 'src/modules/tool/services/eccho-catalog.service';
import { IAgentBuilderToolPicks } from '../interfaces/agent-builder.interface';
import { AiDecisionService } from './ai-decision.service';

const GOAL_IDS = new Set<string>(GOALS.map(g => g.id));
const ALL = { limit: Number.MAX_SAFE_INTEGER, offset: 0 };

/**
 * Picks the marketplace tools a new agent should connect, from what the owner
 * says the shop already uses plus its jobs. Never throws: without the AI it
 * falls back to the named tools and the fixed map by job.
 */
@Injectable()
export class AgentBuilderToolsService {
    private readonly logger = new Logger(AgentBuilderToolsService.name);

    constructor(
        private readonly aiDecision: AiDecisionService,
        private readonly composio: ComposioCatalogService,
        private readonly eccho: EcchoCatalogService,
        @Inject(CACHE_MANAGER) private readonly cache: Cache,
        private readonly config: ConfigService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    static cacheKey(input: ToolSuggestInput, language: string): string {
        const normalised = JSON.stringify([
            input.businessType,
            [...input.goals].sort(),
            input.uses.trim().toLowerCase().replace(/\s+/g, ' '),
            input.description?.trim().toLowerCase().replace(/\s+/g, ' ') ?? '',
            language,
        ]);
        return `agent-builder:tools:v1:${createHash('sha256').update(normalised).digest('hex')}`;
    }

    async suggestTools(
        workspaceId: string,
        input: ToolSuggestInput,
        language: string
    ): Promise<IAgentBuilderToolPicks> {
        const catalog = await this.catalog();
        const named = namedToolkits(input.uses, catalog);
        const fallback = (): IAgentBuilderToolPicks =>
            this.fallback(input, named, catalog);
        const key = AgentBuilderToolsService.cacheKey(input, language);
        try {
            const cached = await this.cache.get<IAgentBuilderToolPicks>(key);
            if (cached) return cached;

            const budget = (await this.meter?.check(workspaceId)) ?? {
                allowed: true,
            };
            if (!budget.allowed) return fallback();

            const candidates = toolCandidates(named, catalog);
            if (!candidates.length) return fallback();
            const decision = await this.aiDecision.decide(
                toolState(input),
                buildToolQuestions(candidates, catalog)
            );
            await this.recordUsage(workspaceId, decision.usage, decision.model);
            if (!Object.keys(decision.answers).length) return fallback();

            const picks = pickTools(decision.answers, named);
            const reasons = await this.reasons(
                workspaceId,
                picks,
                catalog,
                language,
                input
            );
            const result = {
                tools: picks.map(slug => ({
                    slug,
                    reason: reasons[slug] ?? '',
                })),
            };
            await this.cache.set(
                key,
                result,
                this.config.get<number>('agentBuilder.suggestTtlMs')
            );
            return result;
        } catch (error) {
            this.logger.warn(
                `agent builder tool suggestion failed: ${(error as Error).message}`
            );
            return fallback();
        }
    }

    private async catalog(): Promise<ToolkitSummary[]> {
        const [composio, eccho] = await Promise.all([
            this.composio.getToolkits(ALL).catch(() => ({ items: [] })),
            this.eccho.getToolkits(ALL).catch(() => ({ items: [] })),
        ]);
        return [...eccho.items, ...composio.items];
    }

    private fallback(
        input: ToolSuggestInput,
        named: string[],
        catalog: ToolkitSummary[]
    ): IAgentBuilderToolPicks {
        const goals = input.goals.filter(g => GOAL_IDS.has(g)) as GoalId[];
        const has = new Set(catalog.map(t => t.slug));
        const byJob = recommendTools({ goals }).filter(
            slug => !has.size || has.has(slug)
        );
        const slugs = [...new Set([...named, ...byJob])].slice(0, 4);
        return { tools: slugs.map(slug => ({ slug, reason: '' })) };
    }

    // A failed write keeps the picks: the app shows its own line for each.
    private async reasons(
        workspaceId: string,
        picks: string[],
        catalog: ToolkitSummary[],
        language: string,
        input: ToolSuggestInput
    ): Promise<Record<string, string>> {
        if (!picks.length) return {};
        try {
            const written = await this.aiDecision.write(
                buildToolReasonsAsk(picks, catalog, language),
                toolState(input)
            );
            await this.recordUsage(workspaceId, written.usage, written.model);
            return readToolReasons(written.text, picks);
        } catch (error) {
            this.logger.warn(
                `agent builder tool reasons failed: ${(error as Error).message}`
            );
            return {};
        }
    }

    private async recordUsage(
        workspaceId: string,
        usage: TokenUsageDelta | null,
        model?: string
    ): Promise<void> {
        if (!usage) return;
        await this.meter
            ?.record({
                workspaceId,
                usage,
                source: ENUM_AI_USAGE_SOURCE.AGENT_BUILDER,
                model,
            })
            .catch((err: unknown) =>
                this.logger.warn(`agent builder usage not recorded: ${err}`)
            );
    }
}
