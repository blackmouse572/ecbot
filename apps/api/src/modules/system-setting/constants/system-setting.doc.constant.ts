import { ENUM_SYSTEM_SETTING_KEY } from '../enums/system-setting.enum';

export const SystemSettingDocParamsKey = [
    {
        name: 'key',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        enum: ENUM_SYSTEM_SETTING_KEY,
    },
];
