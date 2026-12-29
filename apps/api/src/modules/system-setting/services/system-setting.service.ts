import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { AI_PROVIDER_KINDS } from 'src/modules/ai-provider/constants/ai-provider.constant';
import { AiProviderRepository } from 'src/modules/ai-provider/repository/repositories/ai-provider.repository';
import { ChatbotModelResponseDto } from 'src/modules/chatbot/dtos/response/chatbot.model.response.dto';
import { ChatbotModelCatalogService } from 'src/modules/chatbot/services/chatbot-model-catalog.service';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import {
    SYSTEM_SETTINGS,
    SYSTEM_SETTING_MODEL_FILTERS,
    SYSTEM_SETTING_MODEL_MAX_LENGTH,
    SYSTEM_SETTING_MODEL_PATTERN,
    SYSTEM_SETTING_PROVIDER_MODEL_PATTERN,
    SYSTEM_SETTING_URL_MAX_LENGTH,
} from '../constants/system-setting.constant';
import { SystemSettingResponseDto } from '../dtos/response/system-setting.response.dto';
import {
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_SOURCE,
    ENUM_SYSTEM_SETTING_TYPE,
} from '../enums/system-setting.enum';
import { ENUM_SYSTEM_SETTING_STATUS_CODE_ERROR } from '../enums/system-setting.status-code.enum';
import {
    ISystemSettingDefinition,
    SystemSettingValue,
} from '../interfaces/system-setting.interface';
import { SystemSettingEntity } from '../repository/entities/system-setting.entity';
import { SystemSettingRepository } from '../repository/repositories/system-setting.repository';

/**
 * Admin-editable system settings. A saved row wins; with no row the service
 * that reads the key uses its own env, then its code default. Every change is
 * validated against the key's definition and written to the activity log.
 */
@Injectable()
export class SystemSettingService {
    constructor(
        private readonly systemSettingRepository: SystemSettingRepository,
        private readonly activityService: ActivityService,
        private readonly modelCatalogService: ChatbotModelCatalogService,
        private readonly aiProviderRepository: AiProviderRepository
    ) {}

    async list(): Promise<SystemSettingResponseDto[]> {
        const rows = await this.systemSettingRepository.findAll();
        const byKey = new Map(rows.map(row => [row.key, row]));

        return SYSTEM_SETTINGS.map(definition =>
            this.map(definition, byKey.get(definition.key))
        );
    }

    /** The OpenRouter models a MODEL setting can be set to. */
    async models(
        key: ENUM_SYSTEM_SETTING_KEY
    ): Promise<ChatbotModelResponseDto[]> {
        const definition = this.definition(key);

        if (!definition.modelKind) {
            throw this.invalid('systemSetting.error.notModel');
        }

        return this.modelCatalogService.list(
            SYSTEM_SETTING_MODEL_FILTERS[definition.modelKind]
        );
    }

    async update(
        key: ENUM_SYSTEM_SETTING_KEY,
        value: SystemSettingValue,
        user: UserEntity
    ): Promise<SystemSettingResponseDto> {
        const definition = this.definition(key);
        const clean = await this.validate(definition, value);
        const existing = await this.systemSettingRepository.findByKey(key);
        const from = existing?.value ?? null;

        let saved: SystemSettingEntity;

        if (existing) {
            existing.value = clean;
            saved = await this.systemSettingRepository.save(existing, {
                actionBy: user.id,
            });
        } else {
            // `actionBy` only stamps audit columns already in the payload.
            saved = await this.systemSettingRepository.create({
                key,
                value: clean,
                createdBy: user.id,
                updatedBy: user.id,
            });
        }

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.UTILITIES,
            metadata: { setting: key, from, to: clean },
        });

        return this.map(definition, saved, user);
    }

    async reset(
        key: ENUM_SYSTEM_SETTING_KEY,
        user: UserEntity
    ): Promise<SystemSettingResponseDto> {
        const definition = this.definition(key);
        const existing = await this.systemSettingRepository.findByKey(key);

        if (existing) {
            await this.systemSettingRepository.delete(
                { key },
                { actionBy: user.id }
            );
            await this.activityService.createByUser(user, {
                action: ENUM_ACTIVITY_ACTION.DELETE,
                subject: ENUM_POLICY_SUBJECT.UTILITIES,
                metadata: { setting: key, from: existing.value, to: null },
            });
        }

        return this.map(definition, undefined);
    }

    private definition(key: ENUM_SYSTEM_SETTING_KEY): ISystemSettingDefinition {
        // The controller's ParseEnumPipe only lets defined keys through.
        return SYSTEM_SETTINGS.find(definition => definition.key === key)!;
    }

    private async validate(
        definition: ISystemSettingDefinition,
        value: SystemSettingValue
    ): Promise<SystemSettingValue> {
        if (definition.type === ENUM_SYSTEM_SETTING_TYPE.MODEL) {
            const model = typeof value === 'string' ? value.trim() : '';

            if (
                model.length === 0 ||
                model.length > SYSTEM_SETTING_MODEL_MAX_LENGTH
            ) {
                throw this.invalid('systemSetting.error.invalidModel');
            }

            const onProvider =
                SYSTEM_SETTING_PROVIDER_MODEL_PATTERN.exec(model);

            if (onProvider) {
                const provider = await this.aiProviderRepository.findBySlug(
                    onProvider[1]
                );

                if (!provider) {
                    throw this.invalid('systemSetting.error.unknownProvider');
                }

                if (
                    !AI_PROVIDER_KINDS[provider.kind].jobs.includes(
                        definition.key
                    )
                ) {
                    throw this.invalid('systemSetting.error.providerCannot');
                }

                return model;
            }

            if (SYSTEM_SETTING_MODEL_PATTERN.test(model)) {
                return model;
            }

            throw this.invalid('systemSetting.error.invalidModel');
        }

        if (definition.type === ENUM_SYSTEM_SETTING_TYPE.URL) {
            return this.validateUrl(value);
        }

        if (
            typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= definition.min! &&
            value <= definition.max!
        ) {
            return value;
        }

        throw this.invalid('systemSetting.error.invalidSeconds', {
            min: definition.min,
            max: definition.max,
        });
    }

    /**
     * An https address with a host, kept as origin + path without a trailing
     * slash. No query, hash or user:pass: each would swallow the /<platform>
     * path the catalog adds, and the setting must not hold a secret.
     */
    private validateUrl(value: SystemSettingValue): string {
        const raw = typeof value === 'string' ? value.trim() : '';
        let url: URL | undefined;

        try {
            url = new URL(raw);
        } catch {
            url = undefined;
        }

        if (
            !url ||
            url.protocol !== 'https:' ||
            !url.hostname ||
            url.search ||
            url.hash ||
            url.username ||
            url.password ||
            raw.length > SYSTEM_SETTING_URL_MAX_LENGTH
        ) {
            throw this.invalid('systemSetting.error.invalidUrl');
        }

        return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
    }

    private invalid(
        message: string,
        messageProperties?: Record<string, number | undefined>
    ): BadRequestException {
        return new BadRequestException({
            statusCode: ENUM_SYSTEM_SETTING_STATUS_CODE_ERROR.INVALID_VALUE,
            message,
            ...(messageProperties && {
                _metadata: { customProperty: { messageProperties } },
            }),
        });
    }

    /** `updatedBy` defaults to the row's populated user. */
    private map(
        definition: ISystemSettingDefinition,
        row: SystemSettingEntity | undefined,
        updatedBy: UserEntity | undefined = row?.updatedBy
    ): SystemSettingResponseDto {
        return plainToInstance(
            SystemSettingResponseDto,
            {
                ...definition,
                value: row?.value ?? null,
                source: row
                    ? ENUM_SYSTEM_SETTING_SOURCE.DATABASE
                    : ENUM_SYSTEM_SETTING_SOURCE.DEFAULT,
                updatedAt: row ? (row.updatedAt ?? row.createdAt) : undefined,
                updatedBy: row ? updatedBy : undefined,
            },
            { excludeExtraneousValues: true }
        );
    }
}
