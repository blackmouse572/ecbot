import {
    ENUM_SYSTEM_SETTING_GROUP,
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_TYPE,
} from '../enums/system-setting.enum';
import { ISystemSettingDefinition } from '../interfaces/system-setting.interface';

const model = (key: ENUM_SYSTEM_SETTING_KEY): ISystemSettingDefinition => ({
    key,
    group: ENUM_SYSTEM_SETTING_GROUP.AI_MODEL,
    type: ENUM_SYSTEM_SETTING_TYPE.MODEL,
});

/** Every editable setting, in the order the admin app shows them. */
export const SYSTEM_SETTINGS: ISystemSettingDefinition[] = [
    model(ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.CLASSIFIER_FALLBACK_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.GUARDRAIL_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.DECISION_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.EXTRACT_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.WRITE_MODEL),
    model(ENUM_SYSTEM_SETTING_KEY.VISION_MODEL),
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
];

/** OpenRouter model id: `provider/model`, an optional `~` for "latest" aliases. */
export const SYSTEM_SETTING_MODEL_PATTERN =
    /^~?[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i;

export const SYSTEM_SETTING_MODEL_MAX_LENGTH = 120;
