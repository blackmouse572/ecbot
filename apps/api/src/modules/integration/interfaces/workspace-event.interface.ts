import { ENUM_WORKSPACE_EVENT } from '../enums/workspace-event.enum';

export interface IWorkspaceEvent {
    /** 'evt_' + uuid */
    id: string;
    type: ENUM_WORKSPACE_EVENT;
    /** null = platform event */
    workspaceId: string | null;
    /** Ignored for platform events. */
    recipientIds: string[];
    title: string;
    message: string;
    /** Relative, as on the bell. A full URL for a platform event. */
    actionUrl?: string;
    actionText?: string;
    /** Ids and enums only, never customer message text. */
    data: Record<string, string>;
    /** ISO */
    createdAt: string;
}
