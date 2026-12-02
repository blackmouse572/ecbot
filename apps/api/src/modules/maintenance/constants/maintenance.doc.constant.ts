import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';

export const MaintenanceDocParamsScript = [
    {
        name: 'script',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        enum: ENUM_MAINTENANCE_SCRIPT,
    },
];
