import { CUSTOMER_TAG_DEFAULTS } from '../../../src/modules/customer/constants/customer-tag.seed.constant';
import { ENUM_MESSAGE_LANGUAGE } from '../../../src/common/message/enums/message.enum';
import { ENUM_CUSTOMER_TAG_SYSTEM_KEY } from '../../../src/modules/customer/enums/customer-tag.enum';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '../../../src/modules/policy/enums/policy.enum';
import { WORKSPACE_DEFAULT_MEMBER_ROLES } from '../../../src/modules/workspace/constants/workspace.constant';
import { WorkspaceOwnerService } from '../../../src/modules/workspace/services/workspace.owner.service';

// What this spec asserts: the workspace creation hook seeds the 10 default
// customer tags atomically *inside* the same MikroORM session that the rest
// of the workspace setup runs in. This is the contract operators rely on —
// a workspace cannot exist without its baseline tag catalog, and a failure
// in seeding must roll back the workspace itself.

describe('Workspace creation — customer-tag seeding (contract)', () => {
    // Repos / services touched by `create()` before commit. Each is a minimal
    // stub that returns shapes the real service needs to keep going.
    let session: any;
    let em: any;

    let workSpaceRepository: any;
    let workspaceMemberRepository: any;
    let configService: any;
    let helperHashService: any;
    let jwtService: any;
    let helperStringService: any;
    let helperAvatarService: any;
    let workspaceMemberService: any;
    let roleService: any;
    let invitationService: any;
    let knowledgeBaseService: any;
    let customerTagService: any;
    let createdHook: any;

    let service: WorkspaceOwnerService;

    const owner = { id: 'user-owner-1' } as any;
    const dto = { name: 'Acme Workspace', image: '' } as any;

    beforeEach(() => {
        session = {
            begin: jest.fn(),
            commit: jest.fn(),
            rollback: jest.fn(),
        };
        em = {
            fork: jest.fn(() => session),
            commit: jest.fn(),
            rollback: jest.fn(),
            getReference: jest.fn((cls: any, id: string) => ({ id })),
        };

        workSpaceRepository = {
            create: jest.fn().mockResolvedValue({
                id: 'ws-1',
                name: 'Acme Workspace',
            }),
        };
        workspaceMemberRepository = {
            create: jest.fn().mockResolvedValue({ id: 'member-1' }),
        };
        configService = {
            get: jest.fn().mockReturnValue('secret'),
        };
        helperHashService = {};
        jwtService = {};
        helperStringService = {
            random: jest.fn().mockReturnValue('CODE1234'),
        };
        helperAvatarService = {
            generateWorkspaceAvatar: jest
                .fn()
                .mockReturnValue('https://avatar.test/workspace'),
        };
        workspaceMemberService = {};
        roleService = {
            createWorkspaceOwnerRole: jest
                .fn()
                .mockResolvedValue({ id: 'role-owner' }),
            createManyWithWorkspace: jest.fn().mockResolvedValue([]),
        };
        invitationService = {};
        knowledgeBaseService = {
            create: jest.fn().mockResolvedValue({ id: 'kb-1' }),
        };
        customerTagService = {
            create: jest.fn().mockResolvedValue({ id: 'tag-x' }),
        };
        createdHook = {
            onWorkspaceCreated: jest.fn(),
            afterWorkspaceCreated: jest.fn(),
        };

        service = new WorkspaceOwnerService(
            em,
            workSpaceRepository,
            workspaceMemberRepository,
            configService,
            helperHashService,
            jwtService,
            helperStringService,
            helperAvatarService,
            workspaceMemberService,
            roleService,
            invitationService,
            knowledgeBaseService,
            createdHook as never,
            customerTagService,
            {} as never
        );
    });

    it('seeds exactly 10 default customer tags on workspace creation', async () => {
        await service.create(owner, dto);

        expect(customerTagService.create).toHaveBeenCalledTimes(10);
        expect(CUSTOMER_TAG_DEFAULTS.en).toHaveLength(10);
    });

    // The journey stage already tells new from returning customers, by
    // rule. Nothing applied these two tags, so shops saw them stay empty.
    it('does not seed tags that duplicate the journey stage', () => {
        for (const catalog of Object.values(CUSTOMER_TAG_DEFAULTS)) {
            const keys = catalog.map(tag => tag.systemKey);
            expect(keys).not.toContain(ENUM_CUSTOMER_TAG_SYSTEM_KEY.NEW_LEAD);
            expect(keys).not.toContain(
                ENUM_CUSTOMER_TAG_SYSTEM_KEY.RETURNING_CUSTOMER
            );
        }
    });

    it('creates the built-in workspace roles in the same session', async () => {
        await service.create(owner, dto);

        expect(roleService.createManyWithWorkspace).toHaveBeenCalledWith(
            WORKSPACE_DEFAULT_MEMBER_ROLES,
            expect.objectContaining({ id: 'ws-1' }),
            { em: session }
        );
    });

    it('seeds every CUSTOMER_TAG_DEFAULTS entry with the correct (name, emoji, triggersHandoff)', async () => {
        await service.create(owner, dto);

        const seededByName = new Map<string, any>();
        for (const call of customerTagService.create.mock.calls) {
            const [payload] = call;
            seededByName.set(payload.name, payload);
        }

        for (const expected of CUSTOMER_TAG_DEFAULTS.en) {
            const seeded = seededByName.get(expected.name);
            expect(seeded).toBeDefined();
            expect(seeded.workspace).toBe('ws-1');
            expect(seeded.name).toBe(expected.name);
            expect(seeded.emoji).toBe(expected.emoji);
            expect(seeded.description).toBe(expected.description);
            expect(seeded.triggersHandoff).toBe(expected.triggersHandoff);
            expect(seeded.notifiesTeam).toBe(expected.notifiesTeam ?? false);
            expect(seeded.systemKey).toBe(expected.systemKey);
        }
    });

    // A Vietnamese owner saw "Hot lead", "Angry"... in English (#190): the
    // catalog is seeded in the language the owner created the workspace in.
    it("seeds the tags in the creator's language", async () => {
        await service.create(owner, dto, undefined, ENUM_MESSAGE_LANGUAGE.VI);

        const seeded = customerTagService.create.mock.calls.map(
            ([payload]: any[]) => payload
        );
        expect(seeded.map((tag: any) => tag.name)).toEqual(
            CUSTOMER_TAG_DEFAULTS.vi.map(tag => tag.name)
        );
        expect(seeded.map((tag: any) => tag.name)).toContain('Khiếu nại');
        expect(seeded.map((tag: any) => tag.name)).toContain('Đơn hàng mới');
        expect(seeded.map((tag: any) => tag.name)).toContain('Cần nhân viên');
        expect(seeded.map((tag: any) => tag.name)).toContain('Lịch hẹn mới');
        expect(seeded.map((tag: any) => tag.name)).toContain('Đã đặt đơn');
        expect(seeded.filter((tag: any) => tag.triggersHandoff).length).toBe(5);
    });

    it("keeps every language's catalog in step (same key, emoji and handoff flags)", () => {
        const shape = ({
            systemKey,
            emoji,
            triggersHandoff,
            notifiesTeam,
        }: (typeof CUSTOMER_TAG_DEFAULTS.en)[number]) => ({
            systemKey,
            emoji,
            triggersHandoff,
            notifiesTeam,
        });
        for (const catalog of Object.values(CUSTOMER_TAG_DEFAULTS)) {
            expect(catalog.map(shape)).toEqual(
                CUSTOMER_TAG_DEFAULTS.en.map(shape)
            );
        }
    });

    // Analytics finds a default tag by its key, so no two may share one.
    it('gives every default tag its own system key', () => {
        const keys = CUSTOMER_TAG_DEFAULTS.en.map(tag => tag.systemKey);
        expect(new Set(keys).size).toBe(keys.length);
    });

    // #288: Order placed tells the team about an order the order tool
    // placed, and the assistant keeps replying.
    it('seeds Order placed as the only notify-only tag', async () => {
        await service.create(owner, dto);

        const notifyOnly = customerTagService.create.mock.calls
            .map(([payload]: any[]) => payload)
            .filter((tag: any) => tag.notifiesTeam && !tag.triggersHandoff)
            .map((tag: any) => tag.name);
        expect(notifyOnly).toEqual(['Order placed']);
    });

    it('Complaint, Angry, New order, Needs staff and New booking are seeded with triggersHandoff=true; the other 5 are false', async () => {
        await service.create(owner, dto);

        const handoffTrue: string[] = [];
        const handoffFalse: string[] = [];
        for (const call of customerTagService.create.mock.calls) {
            const [payload] = call;
            (payload.triggersHandoff ? handoffTrue : handoffFalse).push(
                payload.name
            );
        }

        // New order hands a confirmed order to the owner when no order tool is
        // connected (#281). Needs staff is the neutral pick when the customer
        // just asks for a person, so they are not marked as complaining (#282).
        // New booking hands a confirmed booking or callback to the owner (#291).
        expect(handoffTrue.sort()).toEqual([
            'Angry',
            'Complaint',
            'Needs staff',
            'New booking',
            'New order',
        ]);
        expect(handoffFalse).toHaveLength(5);
        expect(handoffFalse).not.toContain('Complaint');
        expect(handoffFalse).not.toContain('Angry');
    });

    it('seeds the tags INSIDE the workspace-creation transaction — every customerTagService.create receives the same em as the knowledgeBaseService.create call', async () => {
        await service.create(owner, dto);

        // The knowledge-base seed runs first in the transaction; capture its em.
        const [, kbOptions] = knowledgeBaseService.create.mock.calls[0];
        const transactionEm = kbOptions.em;
        expect(transactionEm).toBe(session);

        // Every tag seed must run on the SAME forked session em — that's how
        // a failure in tag seeding rolls back the whole workspace.
        for (const call of customerTagService.create.mock.calls) {
            const [, options] = call;
            expect(options).toBeDefined();
            expect(options.em).toBe(transactionEm);
        }
    });

    it('rolls back the workspace creation when tag seeding fails (atomicity)', async () => {
        customerTagService.create
            .mockResolvedValueOnce({ id: 'tag-1' })
            .mockRejectedValueOnce(new Error('seed failed'));

        await expect(service.create(owner, dto)).rejects.toThrow('seed failed');

        // Rollback/commit happen on the forked session, not the original em.
        expect(session.rollback).toHaveBeenCalledTimes(1);
        expect(session.commit).not.toHaveBeenCalled();
        expect(createdHook.afterWorkspaceCreated).not.toHaveBeenCalled();
    });

    // Phase one (in Ecbot Cloud: assign the default plan) must be undone by
    // the same rollback, so it gets the transaction's em — never the request
    // one.
    it('runs the workspace-created hook inside the transaction', async () => {
        const workspace = await service.create(owner, dto);

        expect(createdHook.onWorkspaceCreated).toHaveBeenCalledWith(
            expect.objectContaining({ id: workspace.id }),
            owner,
            { em: session }
        );
    });

    // Phase two (in Ecbot Cloud: warn the owner when no plan landed) must NOT
    // be undone by a rollback, so it waits until the workspace is committed.
    it('runs the follow-up hook after the commit', async () => {
        const commitOrder: string[] = [];
        session.commit.mockImplementation(() => commitOrder.push('commit'));
        createdHook.afterWorkspaceCreated.mockImplementation(() =>
            commitOrder.push('after')
        );

        const workspace = await service.create(owner, dto);

        expect(createdHook.afterWorkspaceCreated).toHaveBeenCalledWith(
            expect.objectContaining({ id: workspace.id }),
            owner
        );
        expect(commitOrder).toEqual(['commit', 'after']);
    });

    // The workspace is already committed; a failing follow-up must not undo it.
    it('still returns the workspace when the follow-up hook fails', async () => {
        createdHook.afterWorkspaceCreated.mockRejectedValue(
            new Error('notifications down')
        );

        await expect(service.create(owner, dto)).resolves.toEqual(
            expect.objectContaining({ id: 'ws-1' })
        );
        expect(session.rollback).not.toHaveBeenCalled();
    });

    // The public build has no hook provider at all: creation must still go
    // through, and the service holds no notification dependency to warn with.
    it('creates the workspace when no hook is provided', async () => {
        service = new WorkspaceOwnerService(
            em,
            workSpaceRepository,
            workspaceMemberRepository,
            configService,
            helperHashService,
            jwtService,
            helperStringService,
            helperAvatarService,
            workspaceMemberService,
            roleService,
            invitationService,
            knowledgeBaseService,
            undefined,
            customerTagService,
            {} as never
        );

        await expect(service.create(owner, dto)).resolves.toEqual(
            expect.objectContaining({ id: 'ws-1' })
        );
        expect(session.commit).toHaveBeenCalledTimes(1);
        expect(session.rollback).not.toHaveBeenCalled();
    });
});
