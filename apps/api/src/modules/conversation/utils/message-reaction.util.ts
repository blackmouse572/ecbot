import type { IMessageReactionChange } from '../interfaces/message.interface';
import type { MessageReaction } from '../repository/entities/message.entity';

/**
 * A message's reactions after one change. Every platform keeps one reaction
 * per person, and all Operators react as the one Account: a reaction
 * replaces that person's earlier one, and an unreact clears it whatever the
 * emoji (Meta may send none, WhatsApp sends "").
 */
export function nextReactions(
    reactions: MessageReaction[],
    change: IMessageReactionChange
): MessageReaction[] {
    const samePerson = (entry: MessageReaction) =>
        entry.actorType === change.actorType &&
        (change.actorType === 'operator' || entry.actorId === change.actorId);
    const others = reactions.filter(entry => !samePerson(entry));
    if (change.action === 'unreact') return others;
    return [
        ...others,
        {
            emoji: change.emoji,
            actorType: change.actorType,
            actorId: change.actorId,
            ...(change.reactionExternalId && {
                externalId: change.reactionExternalId,
            }),
            at: change.at,
        },
    ];
}
