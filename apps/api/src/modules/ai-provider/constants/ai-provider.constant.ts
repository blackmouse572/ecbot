import { SYSTEM_SETTINGS } from 'src/modules/system-setting/constants/system-setting.constant';
import {
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_TYPE,
} from 'src/modules/system-setting/enums/system-setting.enum';
import { ENUM_AI_PROVIDER_KIND } from '../enums/ai-provider.enum';
import { IAiProviderKindDefinition } from '../interfaces/ai-provider.interface';

/** Every model setting: the jobs a provider can be given. */
export const AI_PROVIDER_JOBS: ENUM_SYSTEM_SETTING_KEY[] =
    SYSTEM_SETTINGS.filter(
        setting => setting.type === ENUM_SYSTEM_SETTING_TYPE.MODEL
    ).map(setting => setting.key);

/**
 * Jobs every kind can do: text in, text out. AI is ready once each has a
 * working provider; decisions and photos have a fallback or can stay off.
 */
export const AI_PROVIDER_TEXT_JOBS: ENUM_SYSTEM_SETTING_KEY[] = [
    ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL,
    ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL,
    ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_FALLBACK_MODEL,
    ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL,
    ENUM_SYSTEM_SETTING_KEY.EXTRACT_MODEL,
    ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL,
];

const kind = (
    definition: Omit<
        IAiProviderKindDefinition,
        'needsBaseUrl' | 'needsAccountId' | 'needsRegion' | 'keyRequired'
    > &
        Partial<IAiProviderKindDefinition>
): IAiProviderKindDefinition => ({
    keyRequired: true,
    needsBaseUrl: false,
    needsAccountId: false,
    needsRegion: false,
    ...definition,
});

export const AI_PROVIDER_KINDS: Record<
    ENUM_AI_PROVIDER_KIND,
    IAiProviderKindDefinition
> = {
    // The Decisions API is OpenRouter's own, so only OpenRouter does DECISION_MODEL.
    [ENUM_AI_PROVIDER_KIND.OPENROUTER]: kind({
        kind: ENUM_AI_PROVIDER_KIND.OPENROUTER,
        defaultName: 'OpenRouter',
        jobs: [
            ...AI_PROVIDER_TEXT_JOBS,
            ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
            ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL,
        ],
    }),
    [ENUM_AI_PROVIDER_KIND.ANTHROPIC]: kind({
        kind: ENUM_AI_PROVIDER_KIND.ANTHROPIC,
        defaultName: 'Claude',
        jobs: [...AI_PROVIDER_TEXT_JOBS, ENUM_SYSTEM_SETTING_KEY.VISION_MODEL],
    }),
    [ENUM_AI_PROVIDER_KIND.OPENAI]: kind({
        kind: ENUM_AI_PROVIDER_KIND.OPENAI,
        defaultName: 'OpenAI',
        jobs: [...AI_PROVIDER_TEXT_JOBS, ENUM_SYSTEM_SETTING_KEY.VISION_MODEL],
    }),
    [ENUM_AI_PROVIDER_KIND.GOOGLE]: kind({
        kind: ENUM_AI_PROVIDER_KIND.GOOGLE,
        defaultName: 'Google AI',
        jobs: [...AI_PROVIDER_TEXT_JOBS, ENUM_SYSTEM_SETTING_KEY.VISION_MODEL],
    }),
    [ENUM_AI_PROVIDER_KIND.WORKERS_AI]: kind({
        kind: ENUM_AI_PROVIDER_KIND.WORKERS_AI,
        defaultName: 'Cloudflare AI',
        needsAccountId: true,
        jobs: [...AI_PROVIDER_TEXT_JOBS, ENUM_SYSTEM_SETTING_KEY.VISION_MODEL],
    }),
    [ENUM_AI_PROVIDER_KIND.BEDROCK]: kind({
        kind: ENUM_AI_PROVIDER_KIND.BEDROCK,
        defaultName: 'AWS Bedrock',
        needsRegion: true,
        jobs: [...AI_PROVIDER_TEXT_JOBS, ENUM_SYSTEM_SETTING_KEY.VISION_MODEL],
    }),
    // Unknown models: text jobs only, and the key is optional (a local Ollama has none).
    [ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE]: kind({
        kind: ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE,
        defaultName: 'Dịch vụ khác',
        keyRequired: false,
        needsBaseUrl: true,
        jobs: AI_PROVIDER_TEXT_JOBS,
    }),
};

/** Slug of the provider OPENROUTER_API_KEY in env stands for. */
export const AI_PROVIDER_ENV_SLUG = 'openrouter';

export const AI_PROVIDER_SLUG_MAX_LENGTH = 32;
export const AI_PROVIDER_NAME_MAX_LENGTH = 80;

/** How long one model-list call to a provider may take. */
export const AI_PROVIDER_TEST_TIMEOUT_MS = 10_000;

/** Most model ids a test returns. */
export const AI_PROVIDER_TEST_MAX_MODELS = 200;

/** Cloudflare account IDs are 32 hex characters. */
export const AI_PROVIDER_ACCOUNT_ID_PATTERN = /^[a-f0-9]{32}$/i;

/** AWS region, e.g. us-east-1, ap-southeast-1. */
export const AI_PROVIDER_REGION_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d$/;

/** Jobs that use a provider's chat model; every other text job uses its helper model. */
export const AI_PROVIDER_CHAT_JOBS: ENUM_SYSTEM_SETTING_KEY[] = [
    ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL,
    ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL,
];

/** Listed models that can't chat (embeddings, speech, images...): never picked. */
export const AI_PROVIDER_NON_CHAT_MODEL =
    /embed|tts|whisper|image|audio|realtime|transcribe|moderation|rerank|dall-e|search|guard/i;

/**
 * Which listed model a new provider uses for each kind of job, tried in
 * order against its live model list (newest first). With no match: chat
 * takes the first chat model, helper takes chat, and vision takes helper
 * only on kinds whose models all read photos. OpenRouter is absent: it
 * keeps the AI service's built-in defaults.
 */
export const AI_PROVIDER_MODEL_PREFERENCES: Partial<
    Record<
        ENUM_AI_PROVIDER_KIND,
        {
            chat: RegExp[];
            helper: RegExp[];
            vision: RegExp[];
            /** Every chat model of this kind reads photos. */
            allSeePhotos: boolean;
        }
    >
> = {
    [ENUM_AI_PROVIDER_KIND.ANTHROPIC]: {
        chat: [/sonnet/],
        helper: [/haiku/],
        vision: [],
        allSeePhotos: true,
    },
    [ENUM_AI_PROVIDER_KIND.OPENAI]: {
        chat: [/^(?!.*(mini|nano)).*$/],
        helper: [/mini/, /nano/],
        vision: [],
        allSeePhotos: true,
    },
    [ENUM_AI_PROVIDER_KIND.GOOGLE]: {
        chat: [/flash(?!-lite)/],
        helper: [/flash-lite/, /flash/],
        vision: [],
        allSeePhotos: true,
    },
    [ENUM_AI_PROVIDER_KIND.WORKERS_AI]: {
        chat: [/llama-4-scout/, /llama-3\.3-70b/],
        helper: [/llama-4-scout/, /llama-3\.3-70b/],
        vision: [/llama-4-scout/, /vision/],
        allSeePhotos: false,
    },
    [ENUM_AI_PROVIDER_KIND.BEDROCK]: {
        chat: [/anthropic.*sonnet/, /gpt-oss-120b/],
        helper: [/anthropic.*haiku/, /gpt-oss-20b/],
        vision: [/anthropic.*haiku/, /anthropic/],
        allSeePhotos: false,
    },
    [ENUM_AI_PROVIDER_KIND.OPENAI_COMPATIBLE]: {
        chat: [],
        helper: [],
        vision: [],
        allSeePhotos: false,
    },
};
