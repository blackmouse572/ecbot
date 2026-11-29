import { ENUM_USER_STATUS } from '@app/modules/user/enums/user.enum';
import {
    canSeeConversations,
    IConversationReaderMember,
} from './conversation-readers.util';

interface IRecipientUser {
    id: string;
    email: string;
    name: string;
    status?: ENUM_USER_STATUS;
    /** The person's own choice; off means no handover emails. */
    handoffEmails?: boolean;
}

interface IRecipientMember extends IConversationReaderMember {
    user: IRecipientUser;
}

/**
 * Who gets the handover email: the workspace owner, then every active
 * member whose (active) role covers conversations. One email per person,
 * only to active users with an address who have not turned these off.
 */
export function handoffEmailRecipients(
    members: IRecipientMember[],
    owner?: IRecipientUser | null
): IRecipientUser[] {
    const candidates = [
        ...(owner ? [owner] : []),
        ...members.flatMap(m => (canSeeConversations(m) ? [m.user] : [])),
    ];
    const seen = new Set<string>();
    return candidates.filter(u => {
        if (!u?.email || seen.has(u.id)) return false;
        if (u.handoffEmails === false) return false;
        if (u.status && u.status !== ENUM_USER_STATUS.ACTIVE) return false;
        seen.add(u.id);
        return true;
    });
}
