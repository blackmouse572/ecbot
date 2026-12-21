import { ENUM_WORKSPACE_EVENT as E } from '@app/modules/integration/enums/workspace-event.enum';
import {
    canReadEvent,
    IEventReaderMember,
} from '@app/modules/integration/utils/can-read-event.util';
import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT as S,
} from '@app/modules/policy/enums/policy.enum';

const OWNER = 'owner';
const USER = 'user';

const member = (
    subjects: S[],
    overrides: Partial<IEventReaderMember> = {}
): IEventReaderMember => ({
    isActive: true,
    role: {
        isActive: true,
        type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_MEMBER,
        permissions: subjects.map(subject => ({ subject })),
    },
    ...overrides,
});

const can = (type: E, who: IEventReaderMember | null, userId = USER) =>
    canReadEvent(type, who, OWNER, userId);

describe('canReadEvent', () => {
    it.each([
        [E.CONVERSATION_HANDOFF, [S.CONVERSATION]],
        [E.CUSTOMER_TAGGED, [S.CONVERSATION]],
        [E.CHANNEL_FAILING, [S.ACCOUNT]],
        [E.CHANNEL_RECOVERED, [S.ACCOUNT]],
        [E.KNOWLEDGE_FAILED, [S.KNOWLEDGE_BASE]],
        [E.PURCHASE_NEEDS_CONFIRMATION, [S.ORDER, S.CONVERSATION]],
    ])('%s needs every one of %p', (type, subjects) => {
        expect(can(type, member(subjects))).toBe(true);

        for (const missing of subjects) {
            expect(
                can(
                    type,
                    member([S.CHATBOT, ...subjects.filter(s => s !== missing)])
                )
            ).toBe(false);
        }
    });

    it.each([E.TOKENS_LOW, E.PLAN_EXPIRING, E.PLAN_EXPIRED])(
        '%s needs an active membership only',
        type => {
            expect(can(type, member([]))).toBe(true);
            expect(can(type, member([], { isActive: false }))).toBe(false);
            expect(can(type, null)).toBe(false);
        }
    );

    it('refuses a removed member whose role still covers the subject', () => {
        expect(
            can(
                E.CONVERSATION_HANDOFF,
                member([S.CONVERSATION], { isActive: false })
            )
        ).toBe(false);
    });

    it('refuses a role that is missing or turned off', () => {
        expect(
            can(E.CONVERSATION_HANDOFF, member([], { role: undefined }))
        ).toBe(false);
        expect(
            can(
                E.CONVERSATION_HANDOFF,
                member([], {
                    role: {
                        isActive: false,
                        permissions: [{ subject: S.CONVERSATION }],
                    },
                })
            )
        ).toBe(false);
    });

    it('allows the owner role, and the workspace owner without any row', () => {
        expect(
            can(
                E.PURCHASE_NEEDS_CONFIRMATION,
                member([], {
                    role: {
                        isActive: true,
                        type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER,
                        permissions: [],
                    },
                })
            )
        ).toBe(true);
        expect(can(E.PURCHASE_NEEDS_CONFIRMATION, null, OWNER)).toBe(true);
    });

    it('never lets a workspace member read a platform event', () => {
        const platform = Object.values(E).filter(type =>
            type.startsWith('platform.')
        );

        expect(platform.length).toBeGreaterThan(0);

        for (const type of platform) {
            expect(can(type, member(Object.values(S)), OWNER)).toBe(false);
        }
    });
});
