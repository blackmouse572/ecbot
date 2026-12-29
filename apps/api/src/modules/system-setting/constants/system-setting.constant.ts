import { IChatbotModelCatalogFilter } from 'src/modules/chatbot/interfaces/chatbot-model-catalog.interface';
import {
    ENUM_SYSTEM_SETTING_GROUP,
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_MODEL_KIND,
    ENUM_SYSTEM_SETTING_TYPE,
} from '../enums/system-setting.enum';
import { ISystemSettingDefinition } from '../interfaces/system-setting.interface';

const model = (
    key: ENUM_SYSTEM_SETTING_KEY,
    modelKind = ENUM_SYSTEM_SETTING_MODEL_KIND.TEXT
): ISystemSettingDefinition => ({
    key,
    group: ENUM_SYSTEM_SETTING_GROUP.AI_MODEL,
    type: ENUM_SYSTEM_SETTING_TYPE.MODEL,
    modelKind,
});

/** Every editable setting, in the order the admin app shows them. */
export const SYSTEM_SETTINGS: ISystemSettingDefinition[] = [
    model(ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_FALLBACK_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL),
    model(
        ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL,
        ENUM_SYSTEM_SETTING_MODEL_KIND.DECISIONS
    ),
    model(ENUM_SYSTEM_SETTING_KEY.EXTRACT_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL),
    model(
        ENUM_SYSTEM_SETTING_KEY.VISION_MODEL,
        ENUM_SYSTEM_SETTING_MODEL_KIND.VISION
    ),
    {
        key: ENUM_SYSTEM_SETTING_KEY.CHAT_MODEL_TIMEOUT_SECONDS,
        group: ENUM_SYSTEM_SETTING_GROUP.AI_TIMEOUT,
        type: ENUM_SYSTEM_SETTING_TYPE.SECONDS,
        min: 5,
        max: 300,
    },
    {
        key: ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_TIMEOUT_SECONDS,
        group: ENUM_SYSTEM_SETTING_GROUP.AI_TIMEOUT,
        type: ENUM_SYSTEM_SETTING_TYPE.SECONDS,
        min: 5,
        max: 85, // apps/api waits 90 s for the classifier.
    },
    {
        key: ENUM_SYSTEM_SETTING_KEY.ECCHO_COMMERCE_MCP_URL,
        group: ENUM_SYSTEM_SETTING_GROUP.TOOLS,
        type: ENUM_SYSTEM_SETTING_TYPE.URL,
    },
];

/** OpenRouter model id: `provider/model`, an optional `~` for "latest" aliases. */
export const SYSTEM_SETTING_MODEL_PATTERN =
    /^~?[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i;

/**
 * A model on an added AI provider: `<slug>:<model>`. The slug has no `/`, so a
 * bare OpenRouter id (which always has one before any `:`) never matches.
 * The model part is the provider's own id and may hold `:` or `/` (Bedrock
 * `...-v1:0`, Workers AI `@cf/meta/...`).
 */
export const SYSTEM_SETTING_PROVIDER_MODEL_PATTERN =
    /^([a-z0-9][a-z0-9-]*):(\S+)$/;

export const SYSTEM_SETTING_MODEL_MAX_LENGTH = 160;

export const SYSTEM_SETTING_URL_MAX_LENGTH = 500;

/** The OpenRouter models each kind of model setting may pick from. */
export const SYSTEM_SETTING_MODEL_FILTERS: Record<
    ENUM_SYSTEM_SETTING_MODEL_KIND,
    IChatbotModelCatalogFilter
> = {
    [ENUM_SYSTEM_SETTING_MODEL_KIND.TEXT]: {
        input: 'text',
        output: 'text',
        tools: false,
    },
    [ENUM_SYSTEM_SETTING_MODEL_KIND.VISION]: {
        input: 'image',
        output: 'text',
        tools: false,
    },
    [ENUM_SYSTEM_SETTING_MODEL_KIND.DECISIONS]: {
        input: 'text',
        output: 'decisions',
        tools: false,
    },
};
