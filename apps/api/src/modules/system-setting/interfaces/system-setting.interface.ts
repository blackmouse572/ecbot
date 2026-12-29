import {
    ENUM_SYSTEM_SETTING_GROUP,
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_MODEL_KIND,
    ENUM_SYSTEM_SETTING_TYPE,
} from '../enums/system-setting.enum';

export interface ISystemSettingDefinition {
    key: ENUM_SYSTEM_SETTING_KEY;
    group: ENUM_SYSTEM_SETTING_GROUP;
    type: ENUM_SYSTEM_SETTING_TYPE;
    /** MODEL only: which models fit. */
    modelKind?: ENUM_SYSTEM_SETTING_MODEL_KIND;
    /** SECONDS only: the allowed range, inclusive. */
    min?: number;
    max?: number;
}

/** A saved value: a model id, a number of seconds or an address. */
export type SystemSettingValue = string | number;
