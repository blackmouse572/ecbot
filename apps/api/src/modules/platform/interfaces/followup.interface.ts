import {
    ENUM_FOLLOWUP_PROCESS,
    ENUM_FOLLOWUP_STATUS,
} from '../constants/followup.constant';

/**
 * When a followup fires: a relative delay, or a local wall-clock time
 * (`YYYY-MM-DDTHH:mm`, no offset) read in the conversation's timezone.
 */
export type IFollowupWhen = { delayMinutes: number } | { at: string };

/** Everything `fire()` needs to regenerate and deliver the followup message. */
export interface IFollowupJob {
    conversationId: string;
    chatbotId: string;
    userId: string;
    providerId: string;
    /** Null for an anonymous channel sender — there is no Customer yet. */
    customerId?: string | null;
    /** Null when the conversation has no contact point yet (anonymous sender). */
    contactPointId?: string | null;
    prompt: string;
    reason: string;
    triggerMessageId?: string;
}

/** The Cloud Task body: the job plus the id of the row that logs its outcome. */
export type IFollowupTaskPayload = IFollowupJob & {
    jobName: ENUM_FOLLOWUP_PROCESS.FIRE;
    /** Absent on tasks enqueued before followup logging shipped. */
    followupId?: string;
};

export interface IFollowupCreate {
    chatbotId: string;
    conversationId: string;
    prompt: string;
    reason: string;
    triggerMessageId?: string;
    scheduledAt: Date;
}

export interface IFollowupWorkspaceFilter {
    conversationId?: string;
    chatbotId?: string;
    // Every conversation of this customer, across their contact points.
    customerId?: string;
    /** Any of these; none means every status. */
    statuses?: ENUM_FOLLOWUP_STATUS[];
    search?: string;
    limit: number;
    offset: number;
}

export interface IFollowupOutcome {
    status: ENUM_FOLLOWUP_STATUS;
    outcomeReason?: string;
}
