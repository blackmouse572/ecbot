import { BadRequestException } from '@nestjs/common';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import {
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_SOURCE,
} from 'src/modules/system-setting/enums/system-setting.enum';
import { SystemSettingService } from 'src/modules/system-setting/services/system-setting.service';

describe('SystemSettingService', () => {
    const admin = { id: 'u1', name: 'Jaden' } as any;
    const savedAt = new Date('2026-12-14T15:00:00.000Z');
    let rows: Map<string, { key: string; value: unknown; updatedAt?: Date }>;

    let repository: {
        findAll: jest.Mock;
        findByKey: jest.Mock;
        create: jest.Mock;
        save: jest.Mock;
        delete: jest.Mock;
    };

    let activityService: { createByUser: jest.Mock };
    let catalog: { list: jest.Mock };
    let providers: { findBySlug: jest.Mock };

    const build = () =>
        new SystemSettingService(
            repository as any,
            activityService as any,
            catalog as any,
            providers as any
        );

    beforeEach(() => {
        rows = new Map();
        repository = {
            findAll: jest.fn(async () => [...rows.values()]),
            findByKey: jest.fn(async (key: string) => rows.get(key) ?? null),
            create: jest.fn(async (data: { key: string; value: unknown }) => {
                const row = { ...data, updatedAt: savedAt };
                rows.set(data.key, row);

                return row;
            }),
            save: jest.fn(async row => {
                row.updatedAt = savedAt;
                rows.set(row.key, row);

                return row;
            }),
            delete: jest.fn(async ({ key }: { key: string }) => {
                const row = rows.get(key) ?? null;
                rows.delete(key);

                return row;
            }),
        };
        activityService = { createByUser: jest.fn() };
        catalog = { list: jest.fn(async () => []) };
        providers = {
            findBySlug: jest.fn(async (slug: string) =>
                slug === 'claude' ? { slug, kind: 'ANTHROPIC' } : null
            ),
        };
    });

    describe('list', () => {
        it('lists every editable setting, with no value and the default source when nothing is saved', async () => {
            const list = await build().list();

            expect(list.map(item => item.key)).toEqual(
                Object.values(ENUM_SYSTEM_SETTING_KEY)
            );

            const classifier = list.find(
                item => item.key === ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL
            );

            expect(classifier).toMatchObject({
                value: null,
                source: ENUM_SYSTEM_SETTING_SOURCE.DEFAULT,
            });
        });

        it('shows a saved value with the database source', async () => {
            rows.set(ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL, {
                key: ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL,
                value: 'z-ai/glm-5.3-flash',
                updatedAt: savedAt,
            });

            const list = await build().list();

            expect(
                list.find(
                    item =>
                        item.key === ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL
                )
            ).toMatchObject({
                value: 'z-ai/glm-5.3-flash',
                source: ENUM_SYSTEM_SETTING_SOURCE.DATABASE,
                updatedAt: savedAt,
            });
        });

        it('shows who saved a value, without any other user field', async () => {
            rows.set(ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL, {
                key: ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL,
                value: 'a/b',
                updatedAt: savedAt,
                updatedBy: {
                    id: 'u1',
                    name: 'Jaden',
                    password: 'hash',
                    mfaSecret: 'secret',
                },
            } as any);

            const list = await build().list();
            const write = list.find(
                item => item.key === ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL
            )!;

            expect(repository.findAll).toHaveBeenCalled();
            expect(JSON.parse(JSON.stringify(write.updatedBy))).toEqual({
                id: 'u1',
                name: 'Jaden',
            });
        });

        it('ignores a saved row whose key is no longer defined', async () => {
            rows.set('OLD_KEY', { key: 'OLD_KEY', value: 'x' });

            const list = await build().list();

            expect(list.map(item => item.key)).not.toContain('OLD_KEY');
        });
    });

    describe('update', () => {
        it('saves a model, logs who changed it from what to what, and returns the new value', async () => {
            const result = await build().update(
                ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL,
                ' ~deepseek/deepseek-flash-latest ',
                admin
            );

            expect(repository.create).toHaveBeenCalledWith({
                key: ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL,
                value: '~deepseek/deepseek-flash-latest',
                createdBy: 'u1',
                updatedBy: 'u1',
            });
            expect(activityService.createByUser).toHaveBeenCalledWith(admin, {
                action: ENUM_ACTIVITY_ACTION.UPDATE,
                subject: ENUM_POLICY_SUBJECT.UTILITIES,
                metadata: {
                    setting: ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL,
                    from: null,
                    to: '~deepseek/deepseek-flash-latest',
                },
            });
            expect(result).toMatchObject({
                key: ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL,
                value: '~deepseek/deepseek-flash-latest',
                source: ENUM_SYSTEM_SETTING_SOURCE.DATABASE,
                updatedBy: { id: 'u1', name: 'Jaden' },
            });
        });

        it('saves the commerce MCP server address without a trailing slash', async () => {
            const result = await build().update(
                ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL,
                ' https://commerce.example.com/ ',
                admin
            );

            expect(result.value).toBe('https://commerce.example.com');
        });

        it('keeps a path on the commerce MCP server address', async () => {
            const result = await build().update(
                ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL,
                'https://example.com/commerce/',
                admin
            );

            expect(result.value).toBe('https://example.com/commerce');
        });

        it.each([
            'commerce.example.com',
            'http://commerce.example.com',
            'https://',
            '',
            42,
            // Each would swallow the /<platform> path or carry a secret.
            'https://commerce.example.com?x=1',
            'https://commerce.example.com#top',
            'https://user:pass@commerce.example.com',
        ])('refuses %p as the commerce MCP server address', async value => {
            await expect(
                build().update(
                    ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL,
                    value,
                    admin
                )
            ).rejects.toThrow(BadRequestException);
            expect(repository.create).not.toHaveBeenCalled();
        });

        it('saves a model on an added provider as <slug>:<model>', async () => {
            const result = await build().update(
                ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL,
                'claude:claude-haiku-5-5',
                admin
            );

            expect(providers.findBySlug).toHaveBeenCalledWith('claude');
            expect(result.value).toBe('claude:claude-haiku-5-5');
        });

        it('refuses a model on a provider that is not added', async () => {
            await expect(
                build().update(
                    ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL,
                    'gone:some-model',
                    admin
                )
            ).rejects.toThrow(BadRequestException);
            expect(repository.create).not.toHaveBeenCalled();
        });

        it('refuses a job the provider cannot do', async () => {
            await expect(
                build().update(
                    ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL,
                    'claude:claude-haiku-5-5',
                    admin
                )
            ).rejects.toThrow(BadRequestException);
        });

        it('updates the saved row in place when one exists', async () => {
            rows.set(ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL, {
                key: ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL,
                value: 'a/b',
            });

            await build().update(
                ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL,
                'c/d',
                admin
            );

            expect(repository.create).not.toHaveBeenCalled();
            expect(repository.save).toHaveBeenCalledWith(
                expect.objectContaining({ value: 'c/d' }),
                { actionBy: 'u1' }
            );
            expect(activityService.createByUser).toHaveBeenCalledWith(
                admin,
                expect.objectContaining({
                    metadata: expect.objectContaining({
                        from: 'a/b',
                        to: 'c/d',
                    }),
                })
            );
        });

        it.each([
            ['not a model id', 'deepseek flash'],
            ['a number', 12],
            ['empty', '   '],
            ['too long', `a/${'b'.repeat(200)}`],
        ])('rejects a model that is %s', async (_label, value) => {
            await expect(
                build().update(
                    ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL,
                    value,
                    admin
                )
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(repository.create).not.toHaveBeenCalled();
            expect(activityService.createByUser).not.toHaveBeenCalled();
        });

        it('saves a timeout inside its range', async () => {
            await build().update(
                ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_TIMEOUT_SECONDS,
                30,
                admin
            );

            expect(repository.create).toHaveBeenCalledWith({
                key: ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_TIMEOUT_SECONDS,
                value: 30,
                createdBy: 'u1',
                updatedBy: 'u1',
            });
        });

        it.each([
            ['below its range', 1],
            ['above its range', 10_000],
            ['text', '30'],
            ['not finite', Number.NaN],
        ])('rejects a timeout %s', async (_label, value) => {
            await expect(
                build().update(
                    ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL_TIMEOUT_SECONDS,
                    value,
                    admin
                )
            ).rejects.toBeInstanceOf(BadRequestException);
        });
    });

    describe('reset', () => {
        it('deletes the saved value, logs it, and falls back to the default', async () => {
            rows.set(ENUM_SYSTEM_SETTING_KEY.VISION_MODEL, {
                key: ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
                value: 'a/b',
            });

            const result = await build().reset(
                ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
                admin
            );

            expect(repository.delete).toHaveBeenCalledWith(
                { key: ENUM_SYSTEM_SETTING_KEY.VISION_MODEL },
                { actionBy: 'u1' }
            );
            expect(activityService.createByUser).toHaveBeenCalledWith(admin, {
                action: ENUM_ACTIVITY_ACTION.DELETE,
                subject: ENUM_POLICY_SUBJECT.UTILITIES,
                metadata: {
                    setting: ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
                    from: 'a/b',
                    to: null,
                },
            });
            expect(result).toMatchObject({
                value: null,
                source: ENUM_SYSTEM_SETTING_SOURCE.DEFAULT,
            });
        });

        it('does nothing and logs nothing when no value was saved', async () => {
            const result = await build().reset(
                ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
                admin
            );

            expect(repository.delete).not.toHaveBeenCalled();
            expect(activityService.createByUser).not.toHaveBeenCalled();
            expect(result.source).toBe(ENUM_SYSTEM_SETTING_SOURCE.DEFAULT);
        });
    });

    describe('models', () => {
        it.each([
            [
                ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL,
                { input: 'text', output: 'text', tools: false },
            ],
            [
                ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
                { input: 'image', output: 'text', tools: false },
            ],
            [
                ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL,
                { input: 'text', output: 'decisions', tools: false },
            ],
        ])('lists the models %s can use', async (key, filter) => {
            const models = [{ id: 'a/b', name: 'A: B', provider: 'a' }];
            catalog.list.mockResolvedValue(models);

            await expect(build().models(key)).resolves.toBe(models);
            expect(catalog.list).toHaveBeenCalledWith(filter);
        });

        it('refuses a setting that is not a model', async () => {
            await expect(
                build().models(
                    ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_TIMEOUT_SECONDS
                )
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(catalog.list).not.toHaveBeenCalled();
        });
    });
});
