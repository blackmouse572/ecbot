import {
    ENUM_SYSTEM_SETTING_GROUP,
    ENUM_SYSTEM_SETTING_KEY,
    ENUM_SYSTEM_SETTING_TYPE,
} from '../enums/system-setting.enum';

export interface ISystemSettingDefinition {
    key: ENUM_SYSTEM_SETTING_KEY;
    group: ENUM_SYSTEM_SETTING_GROUP;
    type: ENUM_SYSTEM_SETTING_TYPE;
    /** SECONDS only: the allowed range, inclusive. */
    min?: number;
    max?: number;
}

/** A saved value: a model id or a number of seconds. */
export type SystemSettingValue = string | number;
