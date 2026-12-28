import {
    ENUM_AI_PROVIDER_FEATURE,
    ENUM_AI_PROVIDER_FEATURE_REASON,
    ENUM_AI_PROVIDER_FEATURE_STATE,
    ENUM_AI_PROVIDER_KIND,
} from 'src/modules/ai-provider/enums/ai-provider.enum';
import { AiProviderFeatureService } from 'src/modules/ai-provider/services/ai-provider-feature.service';
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';

const { ON, FALLBACK, OFF } = ENUM_AI_PROVIDER_FEATURE_STATE;

function build(
    providers: { slug: string; kind: ENUM_AI_PROVIDER_KIND }[],
    settings: Record<string, string>,
    envKey = ''
) {
    const aiProviderRepository = {
        findAllOrdered: jest.fn().mockResolvedValue(providers),
    };

    const systemSettingRepository = {
        findAll: jest
            .fn()
            .mockResolvedValue(
                Object.entries(settings).map(([key, value]) => ({ key, value }))
            ),
    };

    const configService = {
        get: jest.fn().mockReturnValue(envKey),
    };

    return new AiProviderFeatureService(
        aiProviderRepository as any,
        systemSettingRepository as any,
        configService as any
    );
}

function byJob<T extends { job: string }>(rows: T[]): Record<string, T> {
    return Object.fromEntries(rows.map(row => [row.job, row]));
}

describe('AiProviderFeatureService', () => {
    it('shows every feature on when OpenRouter is in env', async () => {
        const rows = byJob(await build([], {}, 'sk-or-env').list());

        expect(rows[ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL]).toEqual({
            job: ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL,
            provider: 'openrouter',
            state: ON,
        });
        expect(rows[ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL].state).toBe(ON);
        expect(rows[ENUM_AI_PROVIDER_FEATURE.KNOWLEDGE_SEARCH].state).toBe(ON);
    });

    it('runs decisions and search on their fallback with only Claude', async () => {
        const claude = {
            slug: 'claude',
            kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
        };

        const rows = byJob(
            await build([claude], {
                [ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL]:
                    'claude:claude-sonnet-5-6',
                [ENUM_SYSTEM_SETTING_KEY.EXTRACT_MODEL]:
                    'claude:claude-haiku-5-5',
            }).list()
        );

        expect(rows[ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL]).toEqual({
            job: ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL,
            model: 'claude:claude-sonnet-5-6',
            provider: 'claude',
            state: ON,
        });
        expect(rows[ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL]).toEqual({
            job: ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL,
            state: FALLBACK,
            reason: ENUM_AI_PROVIDER_FEATURE_REASON.NO_OPENROUTER,
        });
        expect(rows[ENUM_AI_PROVIDER_FEATURE.KNOWLEDGE_SEARCH]).toEqual({
            job: ENUM_AI_PROVIDER_FEATURE.KNOWLEDGE_SEARCH,
            state: FALLBACK,
            reason: ENUM_AI_PROVIDER_FEATURE_REASON.NO_OPENROUTER,
        });
        // Left on the OpenRouter default, which is not there.
        expect(rows[ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL]).toEqual({
            job: ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL,
            state: OFF,
            reason: ENUM_AI_PROVIDER_FEATURE_REASON.NO_PROVIDER,
        });
    });

    it('turns decisions off when the extract model is off too', async () => {
        const rows = byJob(await build([], {}).list());

        expect(rows[ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL].state).toBe(OFF);
    });

    it('turns a job off when its provider is gone', async () => {
        const rows = byJob(
            await build(
                [],
                {
                    [ENUM_SYSTEM_SETTING_KEY.VISION_MODEL]:
                        'removed:some-model',
                },
                'sk-or-env'
            ).list()
        );

        expect(rows[ENUM_SYSTEM_SETTING_KEY.VISION_MODEL]).toEqual({
            job: ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
            model: 'removed:some-model',
            state: OFF,
            reason: ENUM_AI_PROVIDER_FEATURE_REASON.NO_PROVIDER,
        });
    });

    it('names an added OpenRouter as the provider of a bare id', async () => {
        const rows = byJob(
            await build(
                [
                    {
                        slug: 'openrouter-2',
                        kind: ENUM_AI_PROVIDER_KIND.OPENROUTER,
                    },
                ],
                {
                    [ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL]:
                        'z-ai/glm-5.3-flash',
                }
            ).list()
        );

        expect(rows[ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL]).toEqual({
            job: ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL,
            model: 'z-ai/glm-5.3-flash',
            provider: 'openrouter-2',
            state: ON,
        });
    });
});
