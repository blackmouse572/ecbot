import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';
import { ENUM_AI_PROVIDER_KIND } from '../enums/ai-provider.enum';

/** What it takes to reach one provider: the decrypted key and its extra fields. */
export interface IAiProviderCredentials {
    kind: ENUM_AI_PROVIDER_KIND;
    apiKey?: string;
    baseUrl?: string;
    /** Cloudflare account ID (WORKERS_AI). */
    accountId?: string;
    /** AWS region (BEDROCK). */
    region?: string;
}

/** Extra, non-secret fields kept in the `settings` column. */
export interface IAiProviderSettings {
    accountId?: string;
    region?: string;
}

export interface IAiProviderKindDefinition {
    kind: ENUM_AI_PROVIDER_KIND;
    /** Name a new provider of this kind gets when none is typed. */
    defaultName: string;
    keyRequired: boolean;
    needsBaseUrl: boolean;
    needsAccountId: boolean;
    needsRegion: boolean;
    /** The jobs (model settings) this kind can do. */
    jobs: ENUM_SYSTEM_SETTING_KEY[];
}

/** Which of its models a provider uses for each kind of job. */
export interface IAiProviderModelChoice {
    /** Replies and writing. */
    chat: string;
    /** Short, cheap jobs: tags, summaries, checks, extraction. */
    helper: string;
    /** Reading photos; absent when none of its models can. */
    vision?: string;
}
