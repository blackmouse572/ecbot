import { ForbiddenException } from '@nestjs/common';
import { ClientCredentialMcpService } from '../../../src/modules/client-credential/services/client-credential.mcp.service';
import { ENUM_POLICY_ROLE_TYPE } from '../../../src/modules/policy/enums/policy.enum';
import { PolicyAbilityFactory } from '../../../src/modules/policy/factories/policy.factory';
import { WORKSPACE_DEFAULT_MEMBER_ROLES } from '../../../src/modules/workspace/constants/workspace.constant';

// Signing an assistant in to the MCP server: the consent page gets a one-time
// code, and only the MCP worker's redeem creates "<client> (MCP)" keys.

const role = (name: string) => ({
    name,
    isActive: true,
    type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_MEMBER,
    permissions: WORKSPACE_DEFAULT_MEMBER_ROLES.find(r => r.name === name)!
        .permissions,
});

function build() {
    const store = new Map<string, unknown>();
    const cacheManager = {
        set: jest.fn(async (k: string, v: unknown) => void store.set(k, v)),
        get: jest.fn(async (k: string) => store.get(k)),
        del: jest.fn(async (k: string) => void store.delete(k)),
    };
    const workspaces: Record<string, any> = {
        shop: {
            id: 'shop',
            name: 'Lumi Shop',
            slug: 'lumi-shop',
            owner: { id: 'u1' },
        },
        spa: {
            id: 'spa',
            name: 'Lumi Spa',
            slug: 'lumi-spa',
            owner: { id: 'u2' },
        },
        lab: { id: 'lab', name: 'Lab', slug: 'lab', owner: { id: 'u3' } },
    };
    const roles: Record<string, string> = { spa: 'Manager', lab: 'Sales' };
    const workspaceOwnerService = {
        getListByOwner: jest.fn(async () => [workspaces.shop]),
        findOneByIdOrSlug: jest.fn(
            async (id: string) => workspaces[id] ?? null
        ),
    };
    const workspaceMemberService = {
        getUserWorkspaces: jest.fn(async () => ['spa', 'lab']),
        getMemberWorkspaceRoles: jest.fn(async (workspaceId: string) =>
            roles[workspaceId] ? [{ id: roles[workspaceId] }] : []
        ),
    };
    const roleService = {
        findOneById: jest.fn(async (name: string) => role(name)),
    };
    let n = 0;
    const clientCredentialService = {
        create: jest.fn(async () => {
            n += 1;
            return { id: `c${n}`, key: `key${n}`, secret: `secret${n}` };
        }),
    };
    const service = new ClientCredentialMcpService(
        cacheManager as any,
        clientCredentialService as any,
        workspaceOwnerService as any,
        workspaceMemberService as any,
        roleService as any,
        new PolicyAbilityFactory()
    );
    return { service, clientCredentialService, roles };
}

describe('ClientCredentialMcpService', () => {
    it('lists each workspace with the role and whether keys can be made there', async () => {
        const { service } = build();

        await expect(service.listWorkspaces('u1')).resolves.toEqual([
            {
                id: 'shop',
                name: 'Lumi Shop',
                slug: 'lumi-shop',
                isOwner: true,
                role: null,
                canConnect: true,
            },
            {
                id: 'spa',
                name: 'Lumi Spa',
                slug: 'lumi-spa',
                isOwner: false,
                role: 'Manager',
                canConnect: true,
            },
            {
                id: 'lab',
                name: 'Lab',
                slug: 'lab',
                isOwner: false,
                role: 'Sales',
                canConnect: false,
            },
        ]);
    });

    it('refuses a workspace where the member cannot create API keys', async () => {
        const { service } = build();

        await expect(
            service.issueCode('u1', {
                handle: 'h',
                clientName: 'Claude Code',
                workspaceIds: ['shop', 'lab'],
            })
        ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('creates no key until the code is redeemed, then one per workspace', async () => {
        const { service, clientCredentialService } = build();
        const code = await service.issueCode('u1', {
            handle: 'h',
            clientName: 'Claude Code',
            workspaceIds: ['shop', 'spa'],
        });
        expect(clientCredentialService.create).not.toHaveBeenCalled();

        await expect(service.redeem(code, 'h')).resolves.toEqual({
            userId: 'u1',
            workspaces: [
                {
                    id: 'shop',
                    name: 'Lumi Shop',
                    slug: 'lumi-shop',
                    apiKey: 'key1:secret1',
                },
                {
                    id: 'spa',
                    name: 'Lumi Spa',
                    slug: 'lumi-spa',
                    apiKey: 'key2:secret2',
                },
            ],
        });
        expect(clientCredentialService.create).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'shop' }),
            { name: 'Claude Code (MCP)' },
            'u1'
        );
    });

    it('redeems a code once, and only for the handle it was issued for', async () => {
        const { service } = build();
        const issue = () =>
            service.issueCode('u1', {
                handle: 'h',
                clientName: 'Codex',
                workspaceIds: ['shop'],
            });

        const wrongHandle = await issue();
        await expect(service.redeem(wrongHandle, 'other')).resolves.toBeNull();
        await expect(service.redeem(wrongHandle, 'h')).resolves.toBeNull();

        const code = await issue();
        await expect(service.redeem(code, 'h')).resolves.not.toBeNull();
        await expect(service.redeem(code, 'h')).resolves.toBeNull();
    });

    it('skips a workspace whose role lost API key access before the redeem', async () => {
        const { service, roles } = build();
        const code = await service.issueCode('u1', {
            handle: 'h',
            clientName: 'Codex',
            workspaceIds: ['shop', 'spa'],
        });
        roles.spa = 'Sales';

        const connection = await service.redeem(code, 'h');
        expect(connection?.workspaces.map(w => w.id)).toEqual(['shop']);
    });
});
