import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { HelperEncryptionService } from 'src/common/helper/services/helper.encryption.service';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';
import { SystemSettingService } from 'src/modules/system-setting/services/system-setting.service';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import {
    AI_PROVIDER_ENV_SLUG,
    AI_PROVIDER_JOBS,
    AI_PROVIDER_KINDS,
    AI_PROVIDER_NON_CHAT_MODEL,
    AI_PROVIDER_SLUG_MAX_LENGTH,
    AI_PROVIDER_TEXT_JOBS,
} from '../constants/ai-provider.constant';
import { AiProviderCreateRequestDto } from '../dtos/request/ai-provider.create.request.dto';
import { AiProviderUpdateRequestDto } from '../dtos/request/ai-provider.update.request.dto';
import { AiProviderInternalResponseDto } from '../dtos/response/ai-provider.internal.response.dto';
import { AiProviderListResponseDto } from '../dtos/response/ai-provider.list.response.dto';
import { AiProviderModelGroupListResponseDto } from '../dtos/response/ai-provider.model-group-list.response.dto';
import { AiProviderResponseDto } from '../dtos/response/ai-provider.response.dto';
import { AiProviderSavedResponseDto } from '../dtos/response/ai-provider.saved.response.dto';
import { AiProviderTestResponseDto } from '../dtos/response/ai-provider.test.response.dto';
import {
    ENUM_AI_PROVIDER_KIND,
    ENUM_AI_PROVIDER_SOURCE,
} from '../enums/ai-provider.enum';
import { ENUM_AI_PROVIDER_STATUS_CODE_ERROR } from '../enums/ai-provider.status-code.enum';
import { IAiProviderCredentials } from '../interfaces/ai-provider.interface';
import { AiProviderEntity } from '../repository/entities/ai-provider.entity';
import { AiProviderRepository } from '../repository/repositories/ai-provider.repository';
import { AiProviderClientService } from './ai-provider-client.service';
import { AiProviderJobService } from './ai-provider-job.service';

/**
 * The AI providers this instance runs on. Keys are tested before they are
 * saved, sealed with SECRET_KEY, and only ever leave the API toward the AI
 * service. An OPENROUTER_API_KEY in env shows as a fixed provider and wins.
 */
@Injectable()
export class AiProviderService {
    constructor(
        private readonly aiProviderRepository: AiProviderRepository,
        private readonly clientService: AiProviderClientService,
        private readonly jobService: AiProviderJobService,
        private readonly encryptionService: HelperEncryptionService,
        private readonly activityService: ActivityService,
        private readonly configService: ConfigService,
        private readonly systemSettingService: SystemSettingService
    ) {}

    async list(): Promise<AiProviderListResponseDto> {
        const rows = await this.aiProviderRepository.findAllOrdered();
        const providers = rows.map(row => this.map(row));

        if (this.envOpenRouterKey()) {
            providers.unshift(this.envProvider());
        }

        const gaps = await this.jobService.gaps();
        const ready = AI_PROVIDER_TEXT_JOBS.every(job => !gaps.includes(job));

        return plainToInstance(
            AiProviderListResponseDto,
            { providers, ready },
            { excludeExtraneousValues: true }
        );
    }

    async test(
        dto: AiProviderCreateRequestDto
    ): Promise<AiProviderTestResponseDto> {
        const credentials = this.credentials(dto);
        const models = await this.clientService.listModels(credentials);
        const jobs = await this.jobService.wouldFill(dto.kind, models);

        return plainToInstance(
            AiProviderTestResponseDto,
            { models, jobs },
            { excludeExtraneousValues: true }
        );
    }

    async create(
        dto: AiProviderCreateRequestDto,
        user: UserEntity
    ): Promise<AiProviderSavedResponseDto> {
        this.requireSecretKey();

        // "Dịch vụ khác" has no brand name to fall back on.
        if (
            dto.kind === ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE &&
            !dto.name?.trim()
        ) {
            throw this.error(
                ENUM_AI_PROVIDER_STATUS_CODE_ERROR.MISSING_FIELD,
                'aiProvider.error.missingField'
            );
        }

        const credentials = this.credentials(dto);
        const models = await this.clientService.listModels(credentials);
        const gaps = await this.jobService.gaps();
        const name = dto.name?.trim() || (await this.defaultName(dto.kind));

        const provider = await this.aiProviderRepository.create({
            slug: await this.uniqueSlug(name, dto.kind),
            name,
            kind: dto.kind,
            ...this.sealed(credentials),
            createdBy: user.id,
            updatedBy: user.id,
        });

        let jobs: ENUM_SYSTEM_SETTING_KEY[];

        try {
            jobs = await this.jobService.fill(provider, models, gaps, user);
        } catch (error: unknown) {
            // A refused job save must not leave a half-added provider: a
            // retry would then add "<slug>-2".
            await this.jobService.release(provider.slug, user);
            await this.aiProviderRepository.delete(
                { id: provider.id },
                { actionBy: user.id }
            );
            throw error;
        }

        await this.log(user, ENUM_ACTIVITY_ACTION.CREATE, provider);

        return plainToInstance(
            AiProviderSavedResponseDto,
            { provider: this.map(provider), jobs },
            { excludeExtraneousValues: true }
        );
    }

    async update(
        id: string,
        dto: AiProviderUpdateRequestDto,
        user: UserEntity
    ): Promise<AiProviderResponseDto> {
        const provider = await this.find(id);
        let models: string[] | undefined;

        const changesAccess =
            dto.apiKey !== undefined ||
            dto.baseUrl !== undefined ||
            dto.accountId !== undefined ||
            dto.region !== undefined;

        if (changesAccess) {
            this.requireSecretKey();

            const credentials = this.credentials({
                kind: provider.kind,
                apiKey: dto.apiKey ?? this.openKey(provider),
                baseUrl: dto.baseUrl ?? provider.baseUrl,
                accountId: dto.accountId ?? provider.settings?.accountId,
                region: dto.region ?? provider.settings?.region,
            });

            models = await this.clientService.listModels(credentials);
            Object.assign(provider, this.sealed(credentials));
        }

        if (dto.name?.trim()) {
            provider.name = dto.name.trim();
        }

        const saved = await this.aiProviderRepository.save(provider, {
            actionBy: user.id,
        });

        await this.log(user, ENUM_ACTIVITY_ACTION.UPDATE, saved);

        // Working again (or for the first time): it takes the jobs nobody has.
        if (models) {
            const gaps = await this.jobService.gaps();

            if (gaps.length > 0) {
                await this.jobService.fill(saved, models, gaps, user);
            }
        }

        return this.map(saved);
    }

    /**
     * Deletes the provider and its key. Its jobs are cleared, then the
     * providers left fill them again, oldest first. A provider that can't be
     * reached right now is skipped.
     */
    async remove(id: string, user: UserEntity): Promise<void> {
        const provider = await this.find(id);

        await this.aiProviderRepository.delete({ id }, { actionBy: user.id });
        await this.jobService.release(provider.slug, user);
        await this.log(user, ENUM_ACTIVITY_ACTION.DELETE, provider);

        const left = await this.aiProviderRepository.findAllWithKeys();

        for (const other of left) {
            const gaps = await this.jobService.gaps();

            if (gaps.length === 0) {
                break;
            }

            try {
                const models = await this.clientService.listModels(
                    this.storedCredentials(other)
                );

                await this.jobService.fill(other, models, gaps, user);
            } catch {
                // Unreachable or refused now: its jobs stay off until it is fixed.
            }
        }
    }

    /**
     * The models each provider offers for a job, for the model picker: the
     * OpenRouter catalog (bare ids), then every other provider whose kind can
     * do the job, from its live list (free). A provider whose list fails is
     * left out rather than failing the picker. A key that is no job (the
     * timeouts) has no models.
     */
    async models(
        job: ENUM_SYSTEM_SETTING_KEY
    ): Promise<AiProviderModelGroupListResponseDto> {
        if (!AI_PROVIDER_JOBS.includes(job)) {
            return plainToInstance(AiProviderModelGroupListResponseDto, {
                groups: [],
            });
        }

        const rows = await this.aiProviderRepository.findAllWithKeys();
        const openRouter = this.envOpenRouterKey()
            ? this.envProvider()
            : rows.find(row => row.kind === ENUM_AI_PROVIDER_KIND.OPENROUTER);
        const others = rows.filter(
            row =>
                row.kind !== ENUM_AI_PROVIDER_KIND.OPENROUTER &&
                AI_PROVIDER_KINDS[row.kind].jobs.includes(job)
        );

        const groups = await Promise.all([
            openRouter
                ? this.systemSettingService
                      .models(job)
                      .then(models => ({
                          slug: openRouter.slug,
                          name: openRouter.name,
                          kind: ENUM_AI_PROVIDER_KIND.OPENROUTER,
                          models: models.map(({ id, name }) => ({ id, name })),
                      }))
                      .catch(() => null)
                : null,
            ...others.map(row =>
                this.clientService
                    .listModels(this.storedCredentials(row))
                    .then(models => ({
                        slug: row.slug,
                        name: row.name,
                        kind: row.kind,
                        models: models
                            .filter(
                                model => !AI_PROVIDER_NON_CHAT_MODEL.test(model)
                            )
                            .map(model => ({
                                id: `${row.slug}:${model}`,
                                name: model,
                            })),
                    }))
                    .catch(() => null)
            ),
        ]);

        return plainToInstance(
            AiProviderModelGroupListResponseDto,
            { groups: groups.filter(group => group !== null) },
            { excludeExtraneousValues: true }
        );
    }

    /** Every provider with its key opened, for the AI service. */
    async internalList(): Promise<AiProviderInternalResponseDto[]> {
        const rows = await this.aiProviderRepository.findAllWithKeys();

        return rows.map(row =>
            plainToInstance(
                AiProviderInternalResponseDto,
                {
                    slug: row.slug,
                    kind: row.kind,
                    ...this.storedCredentials(row),
                },
                { excludeExtraneousValues: true }
            )
        );
    }

    private credentials(
        dto: Partial<AiProviderCreateRequestDto> & {
            kind: ENUM_AI_PROVIDER_KIND;
        }
    ): IAiProviderCredentials {
        const definition = AI_PROVIDER_KINDS[dto.kind];

        const missing =
            (definition.keyRequired && !dto.apiKey) ||
            (definition.needsBaseUrl && !dto.baseUrl) ||
            (definition.needsAccountId && !dto.accountId) ||
            (definition.needsRegion && !dto.region);

        if (missing) {
            throw this.error(
                ENUM_AI_PROVIDER_STATUS_CODE_ERROR.MISSING_FIELD,
                'aiProvider.error.missingField'
            );
        }

        return {
            kind: dto.kind,
            apiKey: dto.apiKey?.trim() || undefined,
            baseUrl: definition.needsBaseUrl ? dto.baseUrl : undefined,
            accountId: definition.needsAccountId ? dto.accountId : undefined,
            region: definition.needsRegion ? dto.region : undefined,
        };
    }

    /** The columns that hold a provider's access, key sealed. */
    private sealed(
        credentials: IAiProviderCredentials
    ): Pick<AiProviderEntity, 'apiKey' | 'keyLast4' | 'baseUrl' | 'settings'> {
        const { apiKey, baseUrl, accountId, region } = credentials;

        return {
            apiKey: apiKey
                ? this.encryptionService.secretEncrypt(apiKey)
                : undefined,
            keyLast4: apiKey ? apiKey.slice(-4) : undefined,
            baseUrl,
            settings:
                accountId || region
                    ? {
                          ...(accountId && { accountId }),
                          ...(region && { region }),
                      }
                    : undefined,
        };
    }

    private storedCredentials(row: AiProviderEntity): IAiProviderCredentials {
        return {
            kind: row.kind,
            apiKey: this.openKey(row),
            baseUrl: row.baseUrl ?? undefined,
            accountId: row.settings?.accountId,
            region: row.settings?.region,
        };
    }

    private openKey(row: AiProviderEntity): string | undefined {
        return row.apiKey
            ? this.encryptionService.secretDecrypt(row.apiKey)
            : undefined;
    }

    private async find(id: string): Promise<AiProviderEntity> {
        const provider = await this.aiProviderRepository.findOneWithKey(id);

        if (!provider) {
            throw new NotFoundException({
                statusCode: ENUM_AI_PROVIDER_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'aiProvider.error.notFound',
            });
        }

        return provider;
    }

    /** "OpenAI", then "OpenAI 2", "OpenAI 3"... */
    private async defaultName(kind: ENUM_AI_PROVIDER_KIND): Promise<string> {
        const base = AI_PROVIDER_KINDS[kind].defaultName;

        const names = new Set(
            (await this.aiProviderRepository.findAllOrdered()).map(
                row => row.name
            )
        );

        let name = base;

        for (let n = 2; names.has(name); n++) {
            name = `${base} ${n}`;
        }

        return name;
    }

    /** A slug from the name ("Dịch vụ khác" → "dich-vu-khac"), unique, never the env slug. */
    private async uniqueSlug(
        name: string,
        kind: ENUM_AI_PROVIDER_KIND
    ): Promise<string> {
        const fromName = name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/gi, 'd')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, AI_PROVIDER_SLUG_MAX_LENGTH - 4)
            .replace(/-+$/, '');

        const base = fromName || kind.toLowerCase().replace(/_/g, '-');
        const taken = new Set(await this.aiProviderRepository.slugsLike(base));

        // Kept for the env key even while env has none: one set later must
        // not clash with a saved provider.
        taken.add(AI_PROVIDER_ENV_SLUG);

        let slug = base;

        for (let n = 2; taken.has(slug); n++) {
            slug = `${base}-${n}`;
        }

        return slug;
    }

    private requireSecretKey(): void {
        if (!this.encryptionService.hasSecretKey()) {
            throw this.error(
                ENUM_AI_PROVIDER_STATUS_CODE_ERROR.SECRET_KEY_MISSING,
                'aiProvider.error.secretKeyMissing'
            );
        }
    }

    private envOpenRouterKey(): string {
        return this.configService.get<string>('ai.openRouterApiKey') ?? '';
    }

    private envProvider(): AiProviderResponseDto {
        return plainToInstance(
            AiProviderResponseDto,
            {
                slug: AI_PROVIDER_ENV_SLUG,
                name: AI_PROVIDER_KINDS[ENUM_AI_PROVIDER_KIND.OPENROUTER]
                    .defaultName,
                kind: ENUM_AI_PROVIDER_KIND.OPENROUTER,
                source: ENUM_AI_PROVIDER_SOURCE.ENV,
                keyLast4: this.envOpenRouterKey().slice(-4),
            },
            { excludeExtraneousValues: true }
        );
    }

    private map(row: AiProviderEntity): AiProviderResponseDto {
        return plainToInstance(
            AiProviderResponseDto,
            {
                id: row.id,
                slug: row.slug,
                name: row.name,
                kind: row.kind,
                source: ENUM_AI_PROVIDER_SOURCE.DATABASE,
                keyLast4: row.keyLast4 ?? undefined,
                baseUrl: row.baseUrl ?? undefined,
                accountId: row.settings?.accountId,
                region: row.settings?.region,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt ?? row.createdAt,
            },
            { excludeExtraneousValues: true }
        );
    }

    private async log(
        user: UserEntity,
        action: ENUM_ACTIVITY_ACTION,
        provider: AiProviderEntity
    ): Promise<void> {
        await this.activityService.createByUser(user, {
            action,
            subject: ENUM_POLICY_SUBJECT.UTILITIES,
            metadata: {
                aiProvider: provider.slug,
                kind: provider.kind,
                name: provider.name,
            },
        });
    }

    private error(
        statusCode: ENUM_AI_PROVIDER_STATUS_CODE_ERROR,
        message: string
    ): BadRequestException {
        return new BadRequestException({ statusCode, message });
    }
}
