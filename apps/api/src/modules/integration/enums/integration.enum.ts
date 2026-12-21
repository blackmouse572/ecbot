export enum ENUM_INTEGRATION_PROVIDER {
    TELEGRAM = 'TELEGRAM',
    WEBHOOK = 'WEBHOOK',
    ZALO_BOT = 'ZALO_BOT',
}

export enum ENUM_INTEGRATION_CAPABILITY {
    ALERTS = 'ALERTS',
}

export enum ENUM_INTEGRATION_STATUS {
    ACTIVE = 'ACTIVE',
    ERROR = 'ERROR',
    DISABLED = 'DISABLED',
}

export enum ENUM_INTEGRATION_CHAT_LINK_STATUS {
    ACTIVE = 'ACTIVE',
    INACTIVE = 'INACTIVE',
}

/** `jobName` of the two Cloud Tasks queues. */
export enum ENUM_INTEGRATION_PROCESS {
    FAN_OUT = 'fan-out',
    DELIVER = 'deliver',
}
