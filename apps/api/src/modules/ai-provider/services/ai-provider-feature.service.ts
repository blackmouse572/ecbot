import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { SYSTEM_SETTING_PROVIDER_MODEL_PATTERN } from 'src/modules/system-setting/constants/system-setting.constant';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';
import { SystemSettingRepository } from 'src/modules/system-setting/repository/repositories/system-setting.repository';
import {
    AI_PROVIDER_ENV_SLUG,
    AI_PROVIDER_JOBS,
    AI_PROVIDER_KINDS,
} from '../constants/ai-provider.constant';
import { AiProviderFeatureResponseDto } from '../dtos/response/ai-provider.feature.response.dto';
import {
    ENUM_AI_PROVIDER_FEATURE,
    ENUM_AI_PROVIDER_FEATURE_REASON,
    ENUM_AI_PROVIDER_FEATURE_STATE,
    ENUM_AI_PROVIDER_KIND,
} from '../enums/ai-provider.enum';
import { AiProviderRepository } from '../repository/repositories/ai-provider.repository';

/**
 * How each AI feature runs now, for the AI settings page. Follows the AI
 * service's fallback rule (ADR 0028): decisions use the extract model and
 * knowledge search uses keywords only when no OpenRouter is added; any other
 * job is off when its provider is gone.
 */
@Injectable()
export class AiProviderFeatureService {
    constructor(
        private readonly aiProviderRepository: AiProviderRepository,
        private readonly systemSettingRepository: SystemSettingRepository,
        private readonly configService: ConfigService
    ) {}

    async list(): Promise<AiProviderFeatureResponseDto[]> {
        const [providers, settings] = await Promise.all([
            this.aiProviderRepository.findAllOrdered(),
            this.systemSettingRepository.findAll(),
        ]);

        const bySlug = new Map(providers.map(row => [row.slug, row]));

        const values = new Map(
            settings.map(row => [row.key, String(row.value)])
        );

        // The env key wins, like in the AI service; else the first added OpenRouter.
        const openRouter = this.configService.get<string>('ai.openRouterApiKey')
            ? AI_PROVIDER_ENV_SLUG
            : providers.find(
                  row => row.kind === ENUM_AI_PROVIDER_KIND.OPENROUTER
              )?.slug;

        const jobState = (
            job: ENUM_SYSTEM_SETTING_KEY
        ): AiProviderFeatureResponseDto => {
            const model = values.get(job);

            const slug = SYSTEM_SETTING_PROVIDER_MODEL_PATTERN.exec(
                model ?? ''
            )?.[1];

            const provider = slug ? bySlug.get(slug) : undefined;

            const runsOn = slug
                ? provider &&
                  AI_PROVIDER_KINDS[provider.kind].jobs.includes(job)
                    ? slug
                    : undefined
                : openRouter;

            return runsOn
                ? {
                      job,
                      model,
                      provider: runsOn,
                      state: ENUM_AI_PROVIDER_FEATURE_STATE.ON,
                  }
                : {
                      job,
                      model,
                      state: ENUM_AI_PROVIDER_FEATURE_STATE.OFF,
                      reason: ENUM_AI_PROVIDER_FEATURE_REASON.NO_PROVIDER,
                  };
        };

        const rows = AI_PROVIDER_JOBS.map(jobState);

        const extract = rows.find(
            row => row.job === ENUM_SYSTEM_SETTING_KEY.EXTRACT_MODEL
        );

        const decision = rows.find(
            row => row.job === ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL
        );

        if (
            decision &&
            decision.state === ENUM_AI_PROVIDER_FEATURE_STATE.OFF &&
            !openRouter
        ) {
            decision.state =
                extract?.state === ENUM_AI_PROVIDER_FEATURE_STATE.ON
                    ? ENUM_AI_PROVIDER_FEATURE_STATE.FALLBACK
                    : ENUM_AI_PROVIDER_FEATURE_STATE.OFF;
            decision.reason = ENUM_AI_PROVIDER_FEATURE_REASON.NO_OPENROUTER;
        }

        rows.push(
            openRouter
                ? {
                      job: ENUM_AI_PROVIDER_FEATURE.KNOWLEDGE_SEARCH,
                      provider: openRouter,
                      state: ENUM_AI_PROVIDER_FEATURE_STATE.ON,
                  }
                : {
                      job: ENUM_AI_PROVIDER_FEATURE.KNOWLEDGE_SEARCH,
                      state: ENUM_AI_PROVIDER_FEATURE_STATE.FALLBACK,
                      reason: ENUM_AI_PROVIDER_FEATURE_REASON.NO_OPENROUTER,
                  }
        );

        return rows.map(row =>
            plainToInstance(AiProviderFeatureResponseDto, row, {
                excludeExtraneousValues: true,
            })
        );
    }
}
