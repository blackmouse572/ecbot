import { ENUM_WORKSPACE_EVENT } from '@app/modules/integration/enums/workspace-event.enum';
import {
    canReadEvent,
    IEventReaderMember,
} from '@app/modules/integration/utils/can-read-event.util';
import { mergeMemberships } from '@app/modules/integration/utils/merge-memberships.util';
import {
    ENUM_POLICY_ROLE_TYPE as ROLE,
    ENUM_POLICY_SUBJECT as SUBJECT,
} from '@app/modules/policy/enums/policy.enum';

const row = (
    subjects: SUBJECT[],
    { isActive = true, roleActive = true, type = ROLE.WORKSPACE_MEMBER } = {}
): IEventReaderMember => ({
    isActive,
    role: {
        isActive: roleActive,
        type,
        permissions: subjects.map(subject => ({ subject })),
    },
});

const canReadPurchase = (rows: IEventReaderMember[]) =>
    canReadEvent(
        ENUM_WORKSPACE_EVENT.PURCHASE_NEEDS_CONFIRMATION,
        mergeMemberships(rows),
        'owner',
        'user'
    );

describe('mergeMemberships', () => {
    it('adds up the permissions of every active role', () => {
        expect(
            canReadPurchase([row([SUBJECT.ORDER]), row([SUBJECT.CONVERSATION])])
        ).toBe(true);
    });

    it('takes nothing from an inactive role or an inactive row', () => {
        expect(
            canReadPurchase([
                row([SUBJECT.ORDER]),
                row([SUBJECT.CONVERSATION], { roleActive: false }),
            ])
        ).toBe(false);

        expect(
            canReadPurchase([
                row([SUBJECT.ORDER]),
                row([SUBJECT.CONVERSATION], { isActive: false }),
            ])
        ).toBe(false);
    });

    it('keeps the owner role in any position, only while it is active', () => {
        const owner = { type: ROLE.WORKSPACE_OWNER };

        expect(canReadPurchase([row([]), row([], owner)])).toBe(true);
        expect(canReadPurchase([row([], owner), row([])])).toBe(true);

        expect(
            canReadPurchase([row([]), row([], { ...owner, roleActive: false })])
        ).toBe(false);

        expect(
            canReadPurchase([row([]), row([], { ...owner, isActive: false })])
        ).toBe(false);
    });

    it('is null when no row grants anything', () => {
        expect(mergeMemberships([])).toBeNull();
        expect(mergeMemberships([{ isActive: true, role: null }])).toBeNull();

        expect(
            mergeMemberships([
                row([SUBJECT.ORDER], { isActive: false }),
                row([SUBJECT.ORDER], { roleActive: false }),
            ])
        ).toBeNull();
    });
});
