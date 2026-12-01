import {
    ENUM_INBOUND_DROP,
    ENUM_INBOUND_SKIP,
} from '../constants/inbound-drop.constant';

interface IInboundEventIds {
    platform: string;
    /** The platform's id for the page or bot (known before an account match). */
    accountKey?: string;
    accountId?: string;
    workspaceId?: string;
    conversationId?: string;
    externalMessageId?: string;
}

export interface IInboundDrop extends IInboundEventIds {
    reason: ENUM_INBOUND_DROP;
    level?: 'warning' | 'error';
    /** Short, text-free detail such as an error message or a count. */
    detail?: string;
}

export interface IInboundSkip extends IInboundEventIds {
    reason: ENUM_INBOUND_SKIP;
}
