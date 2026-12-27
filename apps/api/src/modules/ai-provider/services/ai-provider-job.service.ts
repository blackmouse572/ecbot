import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    SYSTEM_SETTINGS,
    SYSTEM_SETTING_PROVIDER_MODEL_PATTERN,
} from 'src/modules/system-setting/constants/system-setting.constant';
import {
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_TYPE,
} from 'src/modules/system-setting/enums/system-setting.enum';
import { SystemSettingRepository } from 'src/modules/system-setting/repository/repositories/system-setting.repository';
import { SystemSettingService } from 'src/modules/system-setting/services/system-setting.service';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import {
    AI_PROVIDER_CHAT_JOBS,
    AI_PROVIDER_KINDS,
} from '../constants/ai-provider.constant';
import { ENUM_AI_PROVIDER_KIND } from '../enums/ai-provider.enum';
import { IAiProviderModelChoice } from '../interfaces/ai-provider.interface';
import { AiProviderEntity } from '../repository/entities/ai-provider.entity';
import { AiProviderRepository } from '../repository/repositories/ai-provider.repository';
import { AiProviderModelPickerService } from './ai-provider-model-picker.service';

/** Every model setting: the jobs a provider can be given. */
const JOBS = SYSTEM_SETTINGS.filter(
    setting => setting.type === ENUM_SYSTEM_SETTING_TYPE.MODEL
).map(setting => setting.key);

/**
 * Gives AI jobs (model settings) to providers. The first provider added takes
 * every job it can; each one added later takes only the jobs still without a
 * working provider. Nothing is shown to the owner while this happens: they
 * can move any job by hand afterwards.
 */
@Injectable()
export class AiProviderJobService {
    constructor(
        private readonly aiProviderRepository: AiProviderRepository,
        private readonly systemSettingRepository: SystemSettingRepository,
        private readonly systemSettingService: SystemSettingService,
        private readonly modelPicker: AiProviderModelPickerService,
        private readonly configService: ConfigService
    ) {}

    /** The jobs `kind` would take if added now, given the models it lists. */
    async wouldFill(
        kind: ENUM_AI_PROVIDER_KIND,
        models: string[]
    ): Promise<ENUM_SYSTEM_SETTING_KEY[]> {
        const gaps = await this.gaps();
        const choice = this.modelPicker.pick(kind, models);

        return gaps.filter(job => this.canTake(kind, choice, job));
    }

    /**
     * Gives `provider` the jobs that had no working provider before it was
     * saved (`gapsBefore`). OpenRouter takes a job by clearing it, so the AI
     * service's built-in OpenRouter default applies.
     */
    async fill(
        provider: AiProviderEntity,
        models: string[],
        gapsBefore: ENUM_SYSTEM_SETTING_KEY[],
        user: UserEntity
    ): Promise<ENUM_SYSTEM_SETTING_KEY[]> {
        const choice = this.modelPicker.pick(provider.kind, models);
        const taken: ENUM_SYSTEM_SETTING_KEY[] = [];

        for (const job of gapsBefore) {
            if (!this.canTake(provider.kind, choice, job)) {
                continue;
            }

            if (provider.kind === ENUM_AI_PROVIDER_KIND.OPENROUTER) {
                await this.systemSettingService.reset(job, user);
            } else {
                await this.systemSettingService.update(
                    job,
                    `${provider.slug}:${this.modelFor(choice!, job)}`,
                    user
                );
            }

            taken.push(job);
        }

        return taken;
    }

    /** Clears every job that pointed at a removed provider's slug. */
    async release(slug: string, user: UserEntity): Promise<void> {
        const settings = await this.systemSettingRepository.findAll();

        for (const setting of settings) {
            if (this.slugOf(setting.value) === slug) {
                await this.systemSettingService.reset(
                    // SAFETY: rows are only ever saved under ENUM_SYSTEM_SETTING_KEY keys.
                    setting.key as ENUM_SYSTEM_SETTING_KEY,
                    user
                );
            }
        }
    }

    /** Jobs with no working provider right now. */
    async gaps(): Promise<ENUM_SYSTEM_SETTING_KEY[]> {
        const [providers, settings] = await Promise.all([
            this.aiProviderRepository.findAllOrdered(),
            this.systemSettingRepository.findAll(),
        ]);

        const bySlug = new Map(providers.map(row => [row.slug, row]));
        const values = new Map(settings.map(row => [row.key, row.value]));

        const hasOpenRouter =
            !!this.configService.get<string>('ai.openRouterApiKey') ||
            providers.some(
                row => row.kind === ENUM_AI_PROVIDER_KIND.OPENROUTER
            );

        return JOBS.filter(job => {
            const slug = this.slugOf(values.get(job));

            if (slug) {
                const provider = bySlug.get(slug);

                return !(
                    provider &&
                    AI_PROVIDER_KINDS[provider.kind].jobs.includes(job)
                );
            }

            // Unset, or a bare OpenRouter id: runs on the default OpenRouter provider.
            return !hasOpenRouter;
        });
    }

    /** The provider slug of a saved model (`<slug>:<model>`); none for a bare OpenRouter id. */
    private slugOf(value: string | number | undefined): string | undefined {
        return SYSTEM_SETTING_PROVIDER_MODEL_PATTERN.exec(
            String(value ?? '')
        )?.[1];
    }

    private canTake(
        kind: ENUM_AI_PROVIDER_KIND,
        choice: IAiProviderModelChoice | null,
        job: ENUM_SYSTEM_SETTING_KEY
    ): boolean {
        if (!AI_PROVIDER_KINDS[kind].jobs.includes(job)) {
            return false;
        }

        if (kind === ENUM_AI_PROVIDER_KIND.OPENROUTER) {
            return true;
        }

        return !!choice && !!this.modelFor(choice, job);
    }

    private modelFor(
        choice: IAiProviderModelChoice,
        job: ENUM_SYSTEM_SETTING_KEY
    ): string | undefined {
        if (job === ENUM_SYSTEM_SETTING_KEY.VISION_MODEL) {
            return choice.vision;
        }

        return AI_PROVIDER_CHAT_JOBS.includes(job)
            ? choice.chat
            : choice.helper;
    }
}
