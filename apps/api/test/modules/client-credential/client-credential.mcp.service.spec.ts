import { ForbiddenException } from '@nestjs/common';
import { ClientCredentialMcpService } from '../../../src/modules/client-credential/services/client-credential.mcp.service';
import { ENUM_POLICY_ROLE_TYPE } from '../../../src/modules/policy/enums/policy.enum';
import { PolicyAbilityFactory } from '../../../src/modules/policy/factories/policy.factory';
import { WORKSPACE_DEFAULT_MEMBER_ROLES } from '../../../src/modules/workspace/constants/workspace.constant';
import { ENUM_WORKSPACE_STATUS } from '../../../src/modules/workspace/enums/workspace.enum';
import { RedisFailoverValueStore } from '@app/common/redis/redis-failover-value.store';
import { redisFailover } from '../../helpers/redis-failover.helper';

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
    // Redis: GETDEL is atomic, so of two redeems only one gets the code.
    const store = new Map<string, string>();
    const redis = {
        client: {
            set: jest.fn(async (k: string, v: string) => void store.set(k, v)),
            getdel: jest.fn(async (k: string) => {
                const v = store.get(k) ?? null;
                store.delete(k);
                return v;
            }),
        },
    };
    const workspaces: Record<string, any> = {
        shop: {
            id: 'shop',
            name: 'Lumi Shop',
            slug: 'lumi-shop',
            avatar: 'https://cdn.test/shop.png',
            owner: { id: 'u1' },
        },
        spa: {
            id: 'spa',
            name: 'Lumi Spa',
            slug: 'lumi-spa',
            owner: { id: 'u2' },
        },
        lab: { id: 'lab', name: 'Lab', slug: 'lab', owner: { id: 'u3' } },
        paused: {
            id: 'paused',
            name: 'Paused',
            slug: 'paused',
            owner: { id: 'u1' },
            status: ENUM_WORKSPACE_STATUS.SUSPENDED,
        },
        gone: {
            id: 'gone',
            name: 'Gone',
            slug: 'gone',
            owner: { id: 'u1' },
            deleted: true,
        },
    };
    const roles: Record<string, string> = { spa: 'Manager', lab: 'Sales' };
    const workspaceOwnerService = {
        getListByOwner: jest.fn(async () => [
            workspaces.shop,
            workspaces.paused,
            workspaces.gone,
        ]),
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
        new RedisFailoverValueStore(redis as any, redisFailover()),
        clientCredentialService as any,
        workspaceOwnerService as any,
        workspaceMemberService as any,
        roleService as any,
        new PolicyAbilityFactory()
    );
    return { service, clientCredentialService, roles, workspaces };
}

describe('ClientCredentialMcpService', () => {
    it('lists each workspace with the role and whether keys can be made there', async () => {
        const { service } = build();

        await expect(service.listWorkspaces('u1')).resolves.toEqual([
            {
                id: 'shop',
                name: 'Lumi Shop',
                slug: 'lumi-shop',
                avatar: 'https://cdn.test/shop.png',
                isOwner: true,
                role: null,
                canConnect: true,
            },
            {
                id: 'spa',
                name: 'Lumi Spa',
                slug: 'lumi-spa',
                avatar: null,
                isOwner: false,
                role: 'Manager',
                canConnect: true,
            },
            {
                id: 'lab',
                name: 'Lab',
                slug: 'lab',
                avatar: null,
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

    it('never lists or connects a suspended or deleted workspace', async () => {
        const { service, clientCredentialService, workspaces } = build();
        const ids = (await service.listWorkspaces('u1')).map(w => w.id);
        expect(ids).not.toContain('paused');
        expect(ids).not.toContain('gone');
        await expect(
            service.issueCode('u1', {
                handle: 'h',
                clientName: 'Codex',
                workspaceIds: ['paused'],
            })
        ).rejects.toBeInstanceOf(ForbiddenException);

        const code = await service.issueCode('u1', {
            handle: 'h',
            clientName: 'Codex',
            workspaceIds: ['shop'],
        });
        workspaces.shop.status = ENUM_WORKSPACE_STATUS.SUSPENDED;
        await expect(service.redeem(code, 'h')).resolves.toBeNull();
        expect(clientCredentialService.create).not.toHaveBeenCalled();
    });

    it('creates keys once when the same code is redeemed twice at the same time', async () => {
        const { service, clientCredentialService } = build();
        const code = await service.issueCode('u1', {
            handle: 'h',
            clientName: 'Codex',
            workspaceIds: ['shop'],
        });

        const results = await Promise.all([
            service.redeem(code, 'h'),
            service.redeem(code, 'h'),
        ]);
        expect(results.filter(Boolean)).toHaveLength(1);
        expect(clientCredentialService.create).toHaveBeenCalledTimes(1);
    });
});
