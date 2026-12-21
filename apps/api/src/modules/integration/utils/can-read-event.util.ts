import { INTEGRATION_EVENT_SUBJECTS } from '../constants/integration.constant';
import { ENUM_WORKSPACE_EVENT } from '../enums/workspace-event.enum';
import { IRoleCoverage, roleCoversSubject } from './role-covers-subject.util';

/** The parts of a member row that decide which events reach them. */
export interface IEventReaderMember {
    isActive: boolean;
    role?: IRoleCoverage | null;
}

/**
 * Whether a person may hear about a workspace event: the workspace owner
 * always, anyone else while they are an active member whose role covers every
 * subject the event is about. Platform events are never readable here.
 */
export function canReadEvent(
    type: ENUM_WORKSPACE_EVENT,
    member: IEventReaderMember | null | undefined,
    workspaceOwnerId: string,
    userId: string
): boolean {
    const subjects = INTEGRATION_EVENT_SUBJECTS[type];

    if (!subjects) return false;

    if (userId === workspaceOwnerId) return true;

    if (!member?.isActive) return false;

    return subjects.every(subject => roleCoversSubject(member.role, subject));
}
