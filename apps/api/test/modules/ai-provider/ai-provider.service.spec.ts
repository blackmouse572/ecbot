import { BadRequestException } from '@nestjs/common';
import { ENUM_AI_PROVIDER_KIND } from 'src/modules/ai-provider/enums/ai-provider.enum';
import { ENUM_AI_PROVIDER_STATUS_CODE_ERROR } from 'src/modules/ai-provider/enums/ai-provider.status-code.enum';
import { AiProviderJobService } from 'src/modules/ai-provider/services/ai-provider-job.service';
import { AiProviderModelPickerService } from 'src/modules/ai-provider/services/ai-provider-model-picker.service';
import { AiProviderService } from 'src/modules/ai-provider/services/ai-provider.service';
import { ENUM_SYSTEM_SETTING_KEY as JOB } from 'src/modules/system-setting/enums/system-setting.enum';

const CLAUDE_MODELS = ['claude-sonnet-5-6', 'claude-haiku-5-5'];
const OPENAI_MODELS = ['gpt-6.2-sol', 'gpt-5.4-mini'];
const OPENROUTER_CATALOG = [
    {
        id: 'deepseek/deepseek-v4',
        name: 'DeepSeek V4',
        provider: 'deepseek',
        contextLength: 128000,
    },
];

describe('AiProviderService', () => {
    const admin = { id: 'u1', name: 'Jaden' } as any;
    let rows: any[];
    let settings: Map<string, { key: string; value: string }>;
    let config: Record<string, string | undefined>;
    let listModels: jest.Mock;
    let hasSecretKey: boolean;
    let activity: { createByUser: jest.Mock };

    const repository = () => ({
        findAllOrdered: jest.fn(async () => rows),
        findAllWithKeys: jest.fn(async () => rows),
        findOneWithKey: jest.fn(
            async (id: string) => rows.find(r => r.id === id) ?? null
        ),
        findBySlug: jest.fn(
            async (slug: string) => rows.find(r => r.slug === slug) ?? null
        ),
        slugsLike: jest.fn(async (prefix: string) =>
            rows.map(r => r.slug).filter(s => s.startsWith(prefix))
        ),
        create: jest.fn(async (data: any) => {
            const row = {
                id: `p${rows.length + 1}`,
                createdAt: new Date(),
                ...data,
            };
            rows.push(row);
            return row;
        }),
        save: jest.fn(async (row: any) => row),
        delete: jest.fn(async ({ id }: { id: string }) => {
            rows = rows.filter(r => r.id !== id);
        }),
    });

    const build = () => {
        const providerRepository = repository();
        const configService = { get: jest.fn((key: string) => config[key]) };
        const settingRepository = {
            findAll: jest.fn(async () => [...settings.values()]),
        };
        const settingService = {
            update: jest.fn(async (key: string, value: string) => {
                settings.set(key, { key, value });
            }),
            reset: jest.fn(async (key: string) => {
                settings.delete(key);
            }),
            models: jest.fn(async () => OPENROUTER_CATALOG),
        };
        const jobs = new AiProviderJobService(
            providerRepository as any,
            settingRepository as any,
            settingService as any,
            new AiProviderModelPickerService(),
            configService as any
        );
        const encryption = {
            hasSecretKey: () => hasSecretKey,
            secretEncrypt: (plain: string) => `sealed(${plain})`,
            secretDecrypt: (sealed: string) =>
                sealed.replace(/^sealed\((.*)\)$/, '$1'),
        };

        return {
            service: new AiProviderService(
                providerRepository as any,
                { listModels } as any,
                jobs,
                encryption as any,
                activity as any,
                configService as any,
                settingService as any
            ),
            providerRepository,
            settingService,
        };
    };

    const statusOf = async (promise: Promise<unknown>) =>
        (
            (await promise.catch(e => e)) as BadRequestException
        ).getResponse() as any;

    beforeEach(() => {
        rows = [];
        settings = new Map();
        config = {};
        hasSecretKey = true;
        activity = { createByUser: jest.fn() };
        listModels = jest.fn(async ({ kind }) =>
            kind === ENUM_AI_PROVIDER_KIND.OPENAI
                ? OPENAI_MODELS
                : CLAUDE_MODELS
        );
    });

    describe('create', () => {
        it('tests the key, saves it sealed with its last 4 characters, and never returns it', async () => {
            const { service } = build();

            const { provider } = await service.create(
                {
                    kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
                    apiKey: 'sk-ant-abc7c2e',
                },
                admin
            );

            expect(listModels).toHaveBeenCalledWith(
                expect.objectContaining({
                    kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
                    apiKey: 'sk-ant-abc7c2e',
                })
            );
            expect(rows[0]).toMatchObject({
                slug: 'claude',
                name: 'Claude',
                apiKey: 'sealed(sk-ant-abc7c2e)',
                keyLast4: '7c2e',
            });
            expect(provider).toMatchObject({
                slug: 'claude',
                name: 'Claude',
                keyLast4: '7c2e',
            });
            expect(JSON.stringify(provider)).not.toContain('sk-ant');
            expect(activity.createByUser).toHaveBeenCalledWith(
                admin,
                expect.objectContaining({
                    metadata: {
                        aiProvider: 'claude',
                        kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
                        name: 'Claude',
                    },
                })
            );
        });

        it('saves nothing when the test fails', async () => {
            listModels.mockRejectedValue(
                new BadRequestException({
                    statusCode: ENUM_AI_PROVIDER_STATUS_CODE_ERROR.KEY_REJECTED,
                })
            );
            const { service, providerRepository } = build();

            await expect(
                service.create(
                    { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'bad' },
                    admin
                )
            ).rejects.toThrow(BadRequestException);
            expect(providerRepository.create).not.toHaveBeenCalled();
        });

        it('refuses to save without SECRET_KEY, before calling the provider', async () => {
            hasSecretKey = false;
            const { service } = build();

            expect(
                await statusOf(
                    service.create(
                        { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk' },
                        admin
                    )
                )
            ).toMatchObject({
                statusCode:
                    ENUM_AI_PROVIDER_STATUS_CODE_ERROR.SECRET_KEY_MISSING,
            });
            expect(listModels).not.toHaveBeenCalled();
        });

        it.each([
            [{ kind: ENUM_AI_PROVIDER_KIND.OPENAI }],
            [{ kind: ENUM_AI_PROVIDER_KIND.WORKERS_AI, apiKey: 'cf' }],
            [{ kind: ENUM_AI_PROVIDER_KIND.BEDROCK, apiKey: 'b' }],
            [
                {
                    kind: ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE,
                    name: 'DeepSeek',
                },
            ],
            [
                {
                    kind: ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE,
                    baseUrl: 'https://api.deepseek.com/v1',
                },
            ],
        ])('refuses %j for a missing field', async dto => {
            const { service } = build();

            expect(
                await statusOf(service.create(dto as any, admin))
            ).toMatchObject({
                statusCode: ENUM_AI_PROVIDER_STATUS_CODE_ERROR.MISSING_FIELD,
            });
        });

        it('lets the same kind be added twice, with its own name and slug', async () => {
            const { service } = build();

            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-1' },
                admin
            );
            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-2' },
                admin
            );

            expect(provider).toMatchObject({
                name: 'OpenAI 2',
                slug: 'openai-2',
            });
        });

        it('makes the slug from a typed name, accents removed', async () => {
            const { service } = build();

            const { provider } = await service.create(
                {
                    kind: ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE,
                    name: 'Máy chủ Đà Nẵng',
                    baseUrl: 'http://vllm:8000/v1',
                },
                admin
            );

            expect(provider.slug).toBe('may-chu-da-nang');
            expect(rows[0].apiKey).toBeUndefined();
        });

        it('keeps the env OpenRouter slug free', async () => {
            config['ai.openRouterApiKey'] = 'sk-or-env1';
            const { service } = build();

            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENROUTER, apiKey: 'sk-or-2' },
                admin
            );

            expect(provider.slug).toBe('openrouter-2');
        });
    });

    describe('jobs', () => {
        it('gives the first provider every job it can do, leaving decisions to OpenRouter', async () => {
            const { service } = build();

            const { jobs } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );

            expect(jobs).not.toContain(JOB.DECISION_MODEL);
            expect(jobs).toContain(JOB.VISION_MODEL);
            expect(settings.get(JOB.CHAT_MODEL)?.value).toBe(
                'claude:claude-sonnet-5-6'
            );
            expect(settings.get(JOB.CLASSIFIER_MODEL)?.value).toBe(
                'claude:claude-haiku-5-5'
            );
            expect(settings.get(JOB.VISION_MODEL)?.value).toBe(
                'claude:claude-haiku-5-5'
            );
        });

        it('gives a later provider only the jobs still without one', async () => {
            const { service } = build();

            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            const { jobs } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-1' },
                admin
            );

            expect(jobs).toEqual([]);
            expect(settings.get(JOB.CHAT_MODEL)?.value).toBe(
                'claude:claude-sonnet-5-6'
            );
        });

        it('lets OpenRouter take the decision job by keeping its built-in default', async () => {
            const { service, settingService } = build();

            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            const { jobs } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENROUTER, apiKey: 'sk-or-1' },
                admin
            );

            expect(jobs).toEqual([JOB.DECISION_MODEL]);
            expect(settingService.update).not.toHaveBeenCalledWith(
                JOB.DECISION_MODEL,
                expect.anything(),
                expect.anything()
            );
        });

        it('changes nothing for a new provider while env OpenRouter covers every job', async () => {
            config['ai.openRouterApiKey'] = 'sk-or-env1';
            const { service, settingService } = build();

            const { jobs } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );

            expect(jobs).toEqual([]);
            expect(settingService.update).not.toHaveBeenCalled();
        });

        it('says which jobs a test key would take, without saving anything', async () => {
            const { service, providerRepository } = build();

            const result = await service.test({
                kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
                apiKey: 'sk-ant-1',
            });

            expect(result.models).toEqual(CLAUDE_MODELS);
            expect(result.jobs).toContain(JOB.CHAT_MODEL);
            expect(providerRepository.create).not.toHaveBeenCalled();
            expect(settings.size).toBe(0);
        });
    });

    describe('slugs', () => {
        it('never takes the env slug, even before env has a key', async () => {
            const { service } = build();
            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENROUTER, apiKey: 'sk-or-1' },
                admin
            );

            expect(provider.slug).toBe('openrouter-2');
        });

        it('leaves no provider behind when its jobs cannot be saved', async () => {
            const { service, settingService } = build();
            settingService.update.mockRejectedValueOnce(
                new BadRequestException({})
            );

            await expect(
                service.create(
                    { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-1' },
                    admin
                )
            ).rejects.toThrow(BadRequestException);
            expect(rows).toEqual([]);
            expect(settings.size).toBe(0);
        });
    });

    describe('models', () => {
        it("lists the OpenRouter catalog, then each added provider's chat models as slug:model", async () => {
            config['ai.openRouterApiKey'] = 'sk-or-env';
            const { service, settingService } = build();
            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            listModels.mockResolvedValueOnce([
                ...CLAUDE_MODELS,
                'claude-embed-1',
            ]);

            const { groups } = await service.models(JOB.CHAT_MODEL);

            expect(settingService.models).toHaveBeenCalledWith(JOB.CHAT_MODEL);
            expect(groups).toEqual([
                {
                    slug: 'openrouter',
                    name: 'OpenRouter',
                    kind: ENUM_AI_PROVIDER_KIND.OPENROUTER,
                    models: [
                        { id: 'deepseek/deepseek-v4', name: 'DeepSeek V4' },
                    ],
                },
                {
                    slug: 'claude',
                    name: 'Claude',
                    kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
                    models: CLAUDE_MODELS.map(model => ({
                        id: `claude:${model}`,
                        name: model,
                    })),
                },
            ]);
        });

        it('leaves out providers that cannot do the job, or whose list fails', async () => {
            const { service } = build();
            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-1' },
                admin
            );

            await expect(service.models(JOB.DECISION_MODEL)).resolves.toEqual({
                groups: [],
            });

            listModels.mockRejectedValueOnce(new BadRequestException({}));
            const { groups } = await service.models(JOB.CHAT_MODEL);

            expect(groups.map(group => group.slug)).toEqual(['openai']);
        });

        it('keeps the other providers when the OpenRouter catalog fails', async () => {
            config['ai.openRouterApiKey'] = 'sk-or-env';
            const { service, settingService } = build();
            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            settingService.models.mockRejectedValueOnce(new Error('down'));
            listModels.mockResolvedValueOnce(CLAUDE_MODELS);

            const { groups } = await service.models(JOB.CHAT_MODEL);

            expect(groups.map(group => group.slug)).toEqual(['claude']);
        });

        it('has no models for a key that is no job', async () => {
            config['ai.openRouterApiKey'] = 'sk-or-env';
            const { service, settingService } = build();

            await expect(
                service.models(JOB.CHAT_MODEL_TIMEOUT_SECONDS)
            ).resolves.toEqual({ groups: [] });
            expect(settingService.models).not.toHaveBeenCalled();
        });
    });

    describe('list', () => {
        it('is not ready with no provider', async () => {
            await expect(build().service.list()).resolves.toMatchObject({
                providers: [],
                ready: false,
            });
        });

        it('lists added providers without keys, and is ready', async () => {
            const { service } = build();
            await service.create(
                {
                    kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
                    apiKey: 'sk-ant-abc7c2e',
                },
                admin
            );

            const list = await service.list();

            expect(list.ready).toBe(true);
            expect(list.providers[0]).toMatchObject({
                slug: 'claude',
                source: 'DATABASE',
            });
            expect(JSON.stringify(list)).not.toContain('sealed');
        });

        it('is not ready while a provider took no text job', async () => {
            // No chat model in its list: saved, but nothing can reply.
            listModels.mockResolvedValue(['text-embedding-3-small']);
            const { service } = build();
            const { jobs } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-1' },
                admin
            );

            expect(jobs).toEqual([]);
            await expect(service.list()).resolves.toMatchObject({
                ready: false,
            });
        });

        it('shows the env OpenRouter key first, as a fixed provider', async () => {
            config['ai.openRouterApiKey'] = 'sk-or-v1-9f3a';
            const list = await build().service.list();

            expect(list).toMatchObject({
                ready: true,
                providers: [
                    { slug: 'openrouter', source: 'ENV', keyLast4: '9f3a' },
                ],
            });
            expect(list.providers[0].id).toBeUndefined();
        });
    });

    describe('update', () => {
        it('renames without touching the slug or calling the provider', async () => {
            const { service } = build();
            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            listModels.mockClear();

            const renamed = await service.update(
                provider.id!,
                { name: 'Claude chính' },
                admin
            );

            expect(renamed).toMatchObject({
                name: 'Claude chính',
                slug: 'claude',
            });
            expect(listModels).not.toHaveBeenCalled();
        });

        it('tests a new key before saving it', async () => {
            const { service } = build();
            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            listModels.mockRejectedValueOnce(new BadRequestException({}));

            await expect(
                service.update(provider.id!, { apiKey: 'sk-ant-bad9' }, admin)
            ).rejects.toThrow(BadRequestException);
            expect(rows[0].apiKey).toBe('sealed(sk-ant-1)');

            await service.update(
                provider.id!,
                { apiKey: 'sk-ant-new8' },
                admin
            );
            expect(rows[0]).toMatchObject({
                apiKey: 'sealed(sk-ant-new8)',
                keyLast4: 'new8',
            });
        });
    });

    describe('update fills', () => {
        it('gives a fixed provider the jobs nobody has', async () => {
            listModels.mockResolvedValueOnce(['text-embedding-3-small']);
            const { service } = build();
            const { provider, jobs } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-1' },
                admin
            );
            expect(jobs).toEqual([]);

            await service.update(provider.id!, { apiKey: 'sk-2' }, admin);

            expect(settings.get(JOB.CHAT_MODEL)?.value).toBe(
                'openai:gpt-6.2-sol'
            );
            await expect(service.list()).resolves.toMatchObject({
                ready: true,
            });
        });
    });

    describe('remove', () => {
        it('deletes the provider, and the providers left take over its jobs', async () => {
            const { service } = build();
            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );
            await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.OPENAI, apiKey: 'sk-1' },
                admin
            );

            await service.remove(provider.id!, admin);

            expect(rows.map(r => r.slug)).toEqual(['openai']);
            expect(settings.get(JOB.CHAT_MODEL)?.value).toBe(
                'openai:gpt-6.2-sol'
            );
            expect(settings.get(JOB.CLASSIFIER_MODEL)?.value).toBe(
                'openai:gpt-5.4-mini'
            );
        });

        it('leaves jobs off when no provider is left', async () => {
            const { service } = build();
            const { provider } = await service.create(
                { kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC, apiKey: 'sk-ant-1' },
                admin
            );

            await service.remove(provider.id!, admin);

            expect(settings.size).toBe(0);
        });
    });

    it('opens the keys for the AI service', async () => {
        const { service } = build();
        await service.create(
            {
                kind: ENUM_AI_PROVIDER_KIND.BEDROCK,
                apiKey: 'br-1',
                region: 'us-east-1',
            },
            admin
        );

        await expect(service.internalList()).resolves.toEqual([
            expect.objectContaining({
                slug: 'aws-bedrock',
                kind: ENUM_AI_PROVIDER_KIND.BEDROCK,
                apiKey: 'br-1',
                region: 'us-east-1',
            }),
        ]);
    });
});
