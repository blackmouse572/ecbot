import { MessageReaction } from '../../../src/modules/conversation/repository/entities/message.entity';
import { nextReactions } from '../../../src/modules/conversation/utils/message-reaction.util';

const at = '2026-12-06T00:00:00.000Z';
const customer = (emoji: string, actorId = 'psid-1'): MessageReaction => ({
    emoji,
    actorType: 'customer',
    actorId,
    at,
});
const operator = (emoji: string, actorId = 'op-1'): MessageReaction => ({
    emoji,
    actorType: 'operator',
    actorId,
    at,
});

describe('nextReactions', () => {
    it('adds a reaction', () => {
        expect(
            nextReactions([], {
                emoji: '❤',
                actorType: 'customer',
                actorId: 'psid-1',
                action: 'react',
                at,
            })
        ).toEqual([customer('❤')]);
    });

    it("replaces the customer's earlier reaction, one per person", () => {
        const result = nextReactions(
            [customer('👍'), customer('😂', 'psid-2')],
            {
                emoji: '❤',
                actorType: 'customer',
                actorId: 'psid-1',
                action: 'react',
                at,
            }
        );
        expect(result).toEqual([customer('😂', 'psid-2'), customer('❤')]);
    });

    it("clears the customer's reaction on unreact, even with no emoji", () => {
        const result = nextReactions(
            [customer('👍'), customer('😂', 'psid-2')],
            {
                emoji: '',
                actorType: 'customer',
                actorId: 'psid-1',
                action: 'unreact',
                at,
            }
        );
        expect(result).toEqual([customer('😂', 'psid-2')]);
    });

    it("keeps one page reaction: a staff reaction replaces any staff member's", () => {
        const result = nextReactions([operator('👍', 'op-2'), customer('😂')], {
            emoji: '❤',
            actorType: 'operator',
            actorId: 'op-1',
            action: 'react',
            at,
        });
        expect(result).toEqual([customer('😂'), operator('❤')]);
    });

    it('clears the page reaction on a staff unreact, whoever added it', () => {
        const result = nextReactions(
            [operator('👍', 'op-2'), operator('❤'), customer('😂')],
            {
                emoji: '❤',
                actorType: 'operator',
                actorId: 'op-1',
                action: 'unreact',
                at,
            }
        );
        expect(result).toEqual([customer('😂')]);
    });
});
