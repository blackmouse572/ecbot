import { ENUM_POLICY_ROLE_TYPE } from '@app/modules/policy/enums/policy.enum';
import { UnprocessableEntityException } from '@nestjs/common';
import { HelperHashService } from '@app/common/helper/services/helper.hash.service';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import { HelperAvatarService } from '@app/common/helper/services/helper.avatar.service';
import { HelperStringService } from '@app/common/helper/services/helper.string.service';
import { InvitationService } from '@app/modules/invitation/services/invitation.service';
import { KnowledgeBaseService } from '@app/modules/knowledge-base/services/knowledge-base.service';
import { CustomerTagService } from '@app/modules/customer/services/customer-tag.service';
import { RoleService } from '@app/modules/role/services/role.service';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { WorkspaceSeatQuotaService } from '../../../../src/modules/workspace/services/workspace-seat-quota.service';
import { WorkspaceMemberService } from '../../../../src/modules/workspace/services/workspace.member.service';
import { WorkspaceOwnerService } from '../../../../src/modules/workspace/services/workspace.owner.service';
import { WorkspaceMemberRepository } from '../../../../src/modules/workspace/repository/repositories/workspace-member.repository';
import { WorkSpaceRepository } from '../../../../src/modules/workspace/repository/repositories/workspace.repository';

describe('WorkspaceOwnerService', () => {
    const mockSeatQuota = {
        assertCanInvite: jest.fn(),
        assertCanAddMember: jest.fn(),
    };
    let service: WorkspaceOwnerService;

    const ownerId = randomUUID();
    const workspace = { id: randomUUID(), name: 'Acme' };
    const url = 'https://app.example.com';

    const mockWorkspaceRepository = {
        findOne: jest.fn(),
        getTotal: jest.fn(),
        create: jest.fn(async (entity: unknown) => entity),
        updateEntity: jest.fn(async (_where: unknown, data: unknown) => data),
    };
    const mockWorkspaceMemberRepository = {
        create: jest.fn(),
        findActiveByWorkspace: jest.fn(),
    };
    const mockSession = {
        begin: jest.fn().mockResolvedValue(undefined),
        commit: jest.fn().mockResolvedValue(undefined),
        rollback: jest.fn().mockResolvedValue(undefined),
    };
    const mockEntityManager = {
        getReference: jest.fn((_e: unknown, id: string) => ({ id })),
        fork: jest.fn(() => mockSession),
    };
    const mockConfigService = {
        get: jest.fn((key: string) =>
            key === 'workspace.invitationKey' ? 'secret' : '7d'
        ),
    };
    const mockJwtService = { sign: jest.fn().mockReturnValue('signed-jwt') };
    const mockRoleService = {
        findOne: jest.fn(),
        isWorkspaceOwnerRole: jest.fn(),
        createWorkspaceOwnerRole: jest
            .fn()
            .mockResolvedValue({ id: 'owner-role' }),
        createManyWithWorkspace: jest.fn().mockResolvedValue([]),
    };
    const mockKnowledgeBaseService = { create: jest.fn() };
    const mockCustomerTagService = { create: jest.fn() };
    const mockInvitationService = {
        checkExistingInvitation: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'invitation-new' }),
        regenerateToken: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                WorkspaceOwnerService,
                {
                    provide: NotificationService,
                    useValue: { createWorkspaceNoPlan: jest.fn() },
                },
                {
                    provide: EntityManager,
                    useValue: mockEntityManager,
                },
                {
                    provide: WorkSpaceRepository,
                    useValue: mockWorkspaceRepository,
                },
                {
                    provide: WorkspaceMemberRepository,
                    useValue: mockWorkspaceMemberRepository,
                },
                { provide: ConfigService, useValue: mockConfigService },
                { provide: HelperHashService, useValue: {} },
                HelperAvatarService,
                { provide: JwtService, useValue: mockJwtService },
                {
                    provide: HelperStringService,
                    useValue: { random: jest.fn().mockReturnValue('CODE') },
                },
                { provide: WorkspaceMemberService, useValue: {} },
                { provide: RoleService, useValue: mockRoleService },
                { provide: InvitationService, useValue: mockInvitationService },
                { provide: WorkspaceSeatQuotaService, useValue: mockSeatQuota },
                {
                    provide: KnowledgeBaseService,
                    useValue: mockKnowledgeBaseService,
                },
                {
                    provide: CustomerTagService,
                    useValue: mockCustomerTagService,
                },
            ],
        }).compile();

        service = module.get<WorkspaceOwnerService>(WorkspaceOwnerService);
        mockWorkspaceRepository.findOne.mockResolvedValue(workspace);
    });

    afterEach(() => {
        jest.clearAllMocks();
        mockJwtService.sign.mockReturnValue('signed-jwt');
        mockInvitationService.create.mockResolvedValue({
            id: 'invitation-new',
        });
    });

    describe('create', () => {
        const owner = { id: ownerId } as any;

        it('stores the picked generated preset', async () => {
            const created = await service.create(owner, {
                name: 'Acme',
                avatarSeed: 'aurora',
            } as any);

            expect(created.avatar).toContain('/loops/svg?seed=aurora');
        });

        it('tints the generated avatar with the picked colour', async () => {
            const created = await service.create(owner, {
                name: 'Acme',
                avatarSeed: 'aurora',
                avatarColor: 'blue',
            } as any);

            expect(created.avatar).toContain(
                '/loops/svg?seed=aurora&scale=1.4&backgroundColor=dbeafe'
            );
        });

        it('falls back to a generated avatar from the slug', async () => {
            const created = await service.create(owner, {
                name: 'Acme',
            } as any);

            expect(created.avatar).toContain('/loops/svg?seed=acme');
        });
    });

    describe('generateInvitationLinkWithDetails', () => {
        it('should sign an HS256 JWT, persist the invitation and return the token/link', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            mockRoleService.findOne.mockResolvedValue({ id: 'member-role' });

            const result = await service.generateInvitationLinkWithDetails(
                ownerId,
                { invitedEmail: 'invitee@mail.com' },
                url,
                workspace as any
            );

            expect(mockJwtService.sign).toHaveBeenCalledWith(
                expect.objectContaining({
                    ownerId,
                    workspaceId: workspace.id,
                    invitedEmail: 'invitee@mail.com',
                }),
                expect.objectContaining({
                    privateKey: 'secret',
                    algorithm: 'HS256',
                })
            );
            expect(result.token).toBe('signed-jwt');
            expect(result.invitationLink).toBe(`${url}/join?tokens=signed-jwt`);
            expect(result.workspaceId).toBe(workspace.id);
            expect(result.invitationId).toBe('invitation-new');
            expect(mockInvitationService.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    workspace: workspace.id,
                    user: ownerId,
                    email: 'invitee@mail.com',
                    token: 'signed-jwt',
                })
            );
        });

        it('refuses a new invitation when the plan has no free seat, before anything is signed or saved', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            const full = new UnprocessableEntityException('seats');
            mockSeatQuota.assertCanInvite.mockRejectedValueOnce(full);

            await expect(
                service.generateInvitationLinkWithDetails(
                    ownerId,
                    { invitedEmail: 'invitee@mail.com' },
                    url,
                    workspace as any
                )
            ).rejects.toBe(full);
            expect(mockSeatQuota.assertCanInvite).toHaveBeenCalledWith(
                workspace.id
            );
            expect(mockJwtService.sign).not.toHaveBeenCalled();
            expect(mockInvitationService.create).not.toHaveBeenCalled();
        });

        it('should be idempotent — return an existing PENDING invitation without re-signing', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue({
                id: 'invitation-existing',
                token: 'existing-token',
                invitationLink: `${url}/join?tokens=existing-token`,
                expiresAt: new Date('2099-08-30T00:00:00Z'),
            });

            const result = await service.generateInvitationLinkWithDetails(
                ownerId,
                { invitedEmail: 'invitee@mail.com' },
                url,
                workspace as any
            );

            expect(result.token).toBe('existing-token');
            expect(result.invitationId).toBe('invitation-existing');
            // Re-sending an invitation takes no new seat.
            expect(mockSeatQuota.assertCanInvite).not.toHaveBeenCalled();
            expect(mockJwtService.sign).not.toHaveBeenCalled();
            expect(mockInvitationService.create).not.toHaveBeenCalled();
        });

        it('should send a fresh link when the existing PENDING invitation has expired', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue({
                id: 'invitation-expired',
                token: 'expired-token',
                role: { id: 'role-admin' },
                expiresAt: new Date(Date.now() - 60_000),
            });
            mockJwtService.sign.mockReturnValue('fresh-token');

            const result = await service.generateInvitationLinkWithDetails(
                ownerId,
                { invitedEmail: 'invitee@mail.com' },
                url,
                workspace as any
            );

            expect(result.token).toBe('fresh-token');
            expect(result.invitationLink).toBe(
                `${url}/join?tokens=fresh-token`
            );
            expect(result.invitationId).toBe('invitation-expired');
            expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
            expect(mockJwtService.sign).toHaveBeenCalledWith(
                expect.objectContaining({ roleId: 'role-admin' }),
                expect.anything()
            );
            expect(mockInvitationService.regenerateToken).toHaveBeenCalledWith(
                'invitation-expired',
                'fresh-token',
                result.expiresAt,
                result.invitationLink
            );
            // Still the same invitation: no new seat, no new row.
            expect(mockSeatQuota.assertCanInvite).not.toHaveBeenCalled();
            expect(mockInvitationService.create).not.toHaveBeenCalled();
        });

        it('should rebuild the idempotent link from the configured url + stored token, never the stored invitationLink column', async () => {
            // A pre-fix row (or any row with a bad/foreign stored link) must
            // not be trusted and re-emailed as-is.
            mockInvitationService.checkExistingInvitation.mockResolvedValue({
                token: 'existing-token',
                invitationLink:
                    'https://attacker.example.com/join?tokens=existing-token',
                expiresAt: new Date('2099-08-30T00:00:00Z'),
            });

            const result = await service.generateInvitationLinkWithDetails(
                ownerId,
                { invitedEmail: 'invitee@mail.com' },
                url,
                workspace as any
            );

            expect(result.invitationLink).toBe(
                `${url}/join?tokens=existing-token`
            );
            expect(result.invitationLink.startsWith(url)).toBe(true);
        });

        it('should throw when the provided roleId does not belong to the workspace', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            mockRoleService.findOne.mockResolvedValue(null);

            await expect(
                service.generateInvitationLinkWithDetails(
                    ownerId,
                    { invitedEmail: 'invitee@mail.com', roleId: 'ghost' },
                    url,
                    workspace as any
                )
            ).rejects.toThrow(NotFoundException);
        });

        it('should reject inviting a member as an owner role', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            mockRoleService.findOne.mockResolvedValue({ id: 'owner-role' });
            mockRoleService.isWorkspaceOwnerRole.mockResolvedValue(true);

            await expect(
                service.generateInvitationLinkWithDetails(
                    ownerId,
                    { invitedEmail: 'invitee@mail.com', roleId: 'owner-role' },
                    url,
                    workspace as any
                )
            ).rejects.toThrow(NotFoundException);
        });

        it('should fall back to the built-in Sales role (not Admin) when no roleId is given', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            mockRoleService.findOne.mockResolvedValue({ id: 'default-member' });

            await service.generateInvitationLinkWithDetails(
                ownerId,
                { invitedEmail: 'invitee@mail.com' },
                url,
                workspace as any
            );

            expect(mockRoleService.findOne).toHaveBeenCalledWith(
                expect.objectContaining({
                    workspace: workspace.id,
                    isActive: true,
                    type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_MEMBER,
                    name: 'Sales',
                })
            );
            expect(mockInvitationService.create).toHaveBeenCalledWith(
                expect.objectContaining({ role: 'default-member' })
            );
        });

        it('refuses with a clear error, not a 500, when the built-in Sales role is off', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            mockRoleService.findOne.mockResolvedValue(null);

            await expect(
                service.generateInvitationLinkWithDetails(
                    ownerId,
                    { invitedEmail: 'invitee@mail.com' },
                    url,
                    workspace as any
                )
            ).rejects.toMatchObject({
                response: {
                    message: 'workspace.error.defaultMemberRoleMissing',
                },
            });
            expect(mockInvitationService.create).not.toHaveBeenCalled();
        });

        it('never re-looks-up the workspace by owner — the passed-in workspace is always the target, even for a caller who does not own it', async () => {
            mockInvitationService.checkExistingInvitation.mockResolvedValue(
                null
            );
            mockRoleService.findOne.mockResolvedValue({ id: 'default-member' });
            // A caller id with no relation to `workspace` at all (not its
            // owner) — the guard already authorized them; the service must
            // not re-derive or gate the target based on ownership.
            const nonOwnerCallerId = randomUUID();

            const result = await service.generateInvitationLinkWithDetails(
                nonOwnerCallerId,
                { invitedEmail: 'invitee@mail.com' },
                url,
                workspace as any
            );

            expect(result.workspaceId).toBe(workspace.id);
            // No owner-scoped (or any) workspace repository lookup happens
            // in this flow anymore.
            expect(mockWorkspaceRepository.findOne).not.toHaveBeenCalled();
        });
    });

    describe('addMemberToWorkspace (owner approves a join request)', () => {
        beforeEach(() => {
            mockWorkspaceMemberRepository.findActiveByWorkspace.mockResolvedValue(
                [{ user: { id: ownerId } }]
            );
            mockRoleService.findOne.mockResolvedValue({ id: 'member-role' });
        });

        it('refuses a new member when the plan has no free seat', async () => {
            const full = new UnprocessableEntityException('seats');
            mockSeatQuota.assertCanAddMember.mockRejectedValueOnce(full);

            await expect(
                service.addMemberToWorkspace(workspace.id, randomUUID())
            ).rejects.toBe(full);
            expect(mockSeatQuota.assertCanAddMember).toHaveBeenCalledWith(
                workspace.id
            );
            expect(mockWorkspaceMemberRepository.create).not.toHaveBeenCalled();
        });

        it('adds the member while a seat is free', async () => {
            await service.addMemberToWorkspace(workspace.id, randomUUID());

            expect(mockWorkspaceMemberRepository.create).toHaveBeenCalledTimes(
                1
            );
        });

        it('refuses with a clear error when the built-in Sales role is off', async () => {
            mockRoleService.findOne.mockResolvedValue(null);

            await expect(
                service.addMemberToWorkspace(workspace.id, randomUUID())
            ).rejects.toMatchObject({
                response: {
                    message: 'workspace.error.defaultMemberRoleMissing',
                },
            });
            expect(mockWorkspaceMemberRepository.create).not.toHaveBeenCalled();
        });

        it('gives an approved join request the built-in Sales role, not Admin', async () => {
            await service.addMemberToWorkspace(workspace.id, randomUUID());

            expect(mockRoleService.findOne).toHaveBeenCalledWith(
                expect.objectContaining({
                    workspace: workspace.id,
                    type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_MEMBER,
                    name: 'Sales',
                })
            );
        });

        it('takes no seat for someone who is already a member', async () => {
            await service.addMemberToWorkspace(workspace.id, ownerId);

            expect(mockSeatQuota.assertCanAddMember).not.toHaveBeenCalled();
            expect(mockWorkspaceMemberRepository.create).not.toHaveBeenCalled();
        });
    });

    describe('parseExpiration', () => {
        it.each([
            ['7d', 7 * 24 * 60 * 60 * 1000],
            ['24h', 24 * 60 * 60 * 1000],
            ['30m', 30 * 60 * 1000],
            ['garbage', 24 * 60 * 60 * 1000],
        ])('parses %s', (input, expected) => {
            expect((service as any).parseExpiration(input)).toBe(expected);
        });
    });

    describe('update', () => {
        const current = () =>
            ({ id: 'ws-1', name: 'Old', slug: 'Old-Slug', avatar: '' }) as any;

        it('keeps a current slug that has capitals, so a rename still saves', async () => {
            const updated = await service.update(current(), {
                name: 'New',
                slug: 'Old-Slug',
            });

            expect(updated).toMatchObject({ name: 'New', slug: 'Old-Slug' });
        });

        it('keeps the current avatar when no image or preset is sent', async () => {
            const workspace = {
                ...current(),
                avatar: 'https://cdn.example.com/current.png',
            };

            const updated = await service.update(workspace, {
                name: 'Old',
                slug: 'Old-Slug',
            });

            expect(updated.avatar).toBe('https://cdn.example.com/current.png');
        });

        it('replaces the avatar with the picked generated preset', async () => {
            const updated = await service.update(current(), {
                name: 'Old',
                slug: 'Old-Slug',
                avatarSeed: 'aurora',
            });

            expect(updated.avatar).toContain('/loops/svg?seed=aurora');
        });

        it('replaces the avatar with the picked preset and colour', async () => {
            const updated = await service.update(current(), {
                name: 'Old',
                slug: 'Old-Slug',
                avatarSeed: 'aurora',
                avatarColor: 'blue',
            } as any);

            expect(updated.avatar).toContain(
                '/loops/svg?seed=aurora&scale=1.4&backgroundColor=dbeafe'
            );
        });

        it('recolours the current generated avatar when only a colour is sent', async () => {
            const updated = await service.update(
                {
                    id: 'ws-1',
                    name: 'Old',
                    slug: 'Old-Slug',
                    avatar: 'https://api.dicebear.com/10.x/loops/svg?seed=coral&scale=1.4',
                } as any,
                {
                    name: 'Old',
                    slug: 'Old-Slug',
                    avatarColor: 'green',
                } as any
            );

            expect(updated.avatar).toContain(
                'seed=coral&scale=1.4&backgroundColor=d1fae5'
            );
        });

        it('leaves an uploaded avatar alone when only a colour is sent', async () => {
            const updated = await service.update(
                {
                    id: 'ws-1',
                    name: 'Old',
                    slug: 'Old-Slug',
                    avatar: 'https://cdn.example.com/current.png',
                } as any,
                { name: 'Old', slug: 'Old-Slug', avatarColor: 'green' } as any
            );

            expect(updated.avatar).toBe('https://cdn.example.com/current.png');
        });

        it('lets an uploaded image win over a preset', async () => {
            const updated = await service.update(current(), {
                name: 'Old',
                slug: 'Old-Slug',
                avatarSeed: 'aurora',
                image: 'https://public.example.com/uploaded.png',
            });

            expect(updated.avatar).toBe(
                'https://public.example.com/uploaded.png'
            );
        });

        it('accepts a changed slug that is already slug-safe', async () => {
            const updated = await service.update(current(), {
                name: 'Old',
                slug: 'new-slug',
            });

            expect(updated).toMatchObject({ slug: 'new-slug' });
        });

        it.each(['New-Slug', 'new slug', 'bếp-nhà'])(
            'rejects a changed slug that is not slug-safe (%s)',
            async slug => {
                await expect(
                    service.update(current(), { name: 'Old', slug })
                ).rejects.toBeInstanceOf(BadRequestException);
                expect(
                    mockWorkspaceRepository.updateEntity
                ).not.toHaveBeenCalled();
            }
        );
    });
});
