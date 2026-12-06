import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { REDIS_AVAILABLE } from 'src/common/redis/redis-availability.provider';
import { RedisConnectionProvider } from 'src/common/redis/redis-connection.provider';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { PolicyAbilityFactory } from 'src/modules/policy/factories/policy.factory';
import { RoleService } from 'src/modules/role/services/role.service';
import { ENUM_WORKSPACE_STATUS } from 'src/modules/workspace/enums/workspace.enum';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import { WorkspaceMemberService } from 'src/modules/workspace/services/workspace.member.service';
import { WorkspaceOwnerService } from 'src/modules/workspace/services/workspace.owner.service';
import { findActiveWorkspaceRoles } from 'src/modules/workspace/utils/workspace-policy.util';
import { ENUM_CLIENT_CREDENTIAL_STATUS_CODE_ERROR } from '../enums/client-credential.status-code.enum';
import { ClientCredentialService } from './client-credential.service';

// Signing an AI assistant in to the Ecbot MCP server (OAuth). The MCP worker
// runs the OAuth flow; the consent page in the app asks which workspaces the
// assistant may use. Allowing stores a one-time code here, bound to the
// worker's consent handle. The worker redeems it server to server, and only
// then is a "<client> (MCP)" client credential created in each workspace, so
// a key secret never passes through the browser and an abandoned or forged
// consent leaves nothing behind.

export const MCP_CONNECT_CODE_TTL_MS = 2 * 60 * 1000;

export interface IMcpConnectWorkspace {
    id: string;
    name: string;
    slug: string;
    avatar: string | null;
    isOwner: boolean;
    // A member's role name, as the role list stores it ("Sales").
    role: string | null;
    // Whether the member may create API keys there, which connecting does.
    canConnect: boolean;
}

interface IMcpConnectCode {
    userId: string;
    handleHash: string;
    clientName: string;
    workspaceIds: string[];
}

export interface IMcpConnection {
    userId: string;
    workspaces: { id: string; name: string; slug: string; apiKey: string }[];
}

@Injectable()
export class ClientCredentialMcpService {
    // Codes live in Redis and are spent with GETDEL, so of concurrent redeems
    // across instances only one gets the code. Without Redis (local dev, one
    // instance) they live in memory.
    private readonly memoryCodes = new Map<
        string,
        { value: string; expiresAt: number }
    >();

    constructor(
        private readonly redis: RedisConnectionProvider,
        @Inject(REDIS_AVAILABLE) private readonly redisAvailable: boolean,
        private readonly clientCredentialService: ClientCredentialService,
        private readonly workspaceOwnerService: WorkspaceOwnerService,
        private readonly workspaceMemberService: WorkspaceMemberService,
        private readonly roleService: RoleService,
        private readonly policyAbilityFactory: PolicyAbilityFactory
    ) {}

    async listWorkspaces(userId: string): Promise<IMcpConnectWorkspace[]> {
        const owned = await this.workspaceOwnerService.getListByOwner(userId);
        const memberIds =
            await this.workspaceMemberService.getUserWorkspaces(userId);
        const ids = [...new Set([...owned.map(w => w.id), ...memberIds])];

        const workspaces = await Promise.all(
            ids.map(id => this.workspaceOwnerService.findOneByIdOrSlug(id))
        );
        return Promise.all(
            workspaces
                .filter(
                    (w): w is WorkspaceEntity =>
                        !!w &&
                        !w.deleted &&
                        w.status !== ENUM_WORKSPACE_STATUS.SUSPENDED
                )
                .map(w => this.describe(w, userId))
        );
    }

    async issueCode(
        userId: string,
        {
            handle,
            clientName,
            workspaceIds,
        }: { handle: string; clientName: string; workspaceIds: string[] }
    ): Promise<string> {
        const allowed = await this.listWorkspaces(userId);
        const unique = [...new Set(workspaceIds)];
        const refused = unique.some(
            id => !allowed.find(w => w.id === id && w.canConnect)
        );
        if (refused) {
            throw new ForbiddenException({
                statusCode:
                    ENUM_CLIENT_CREDENTIAL_STATUS_CODE_ERROR.MCP_WORKSPACE_FORBIDDEN,
                message: 'clientCredential.error.mcpWorkspaceForbidden',
            });
        }

        const code = randomBytes(32).toString('base64url');
        const value: IMcpConnectCode = {
            userId,
            handleHash: this.hash(handle),
            clientName,
            workspaceIds: unique,
        };
        await this.store(this.key(code), JSON.stringify(value));
        return code;
    }

    // Null when the code is unknown, used, expired, or was issued for
    // another consent handle. Permissions are checked again: a role can
    // change in the two minutes a code lives.
    async redeem(code: string, handle: string): Promise<IMcpConnection | null> {
        const value = await this.consume(code);
        if (!value || value.handleHash !== this.hash(handle)) return null;

        const allowed = await this.listWorkspaces(value.userId);
        const targets = value.workspaceIds
            .map(id => allowed.find(w => w.id === id && w.canConnect))
            .filter((w): w is IMcpConnectWorkspace => !!w);
        if (targets.length === 0) return null;

        const workspaces = [];
        for (const target of targets) {
            const workspace =
                await this.workspaceOwnerService.findOneByIdOrSlug(target.id);
            if (!workspace) continue;
            const created = await this.clientCredentialService.create(
                workspace,
                { name: `${value.clientName} (MCP)`.slice(0, 100) },
                value.userId
            );
            workspaces.push({
                id: target.id,
                name: target.name,
                slug: target.slug,
                apiKey: `${created.key}:${created.secret}`,
            });
        }
        return { userId: value.userId, workspaces };
    }

    private async describe(
        workspace: WorkspaceEntity,
        userId: string
    ): Promise<IMcpConnectWorkspace> {
        const roles = await findActiveWorkspaceRoles(
            {
                workspaceMemberService: this.workspaceMemberService,
                roleService: this.roleService,
            },
            workspace.id,
            userId
        );
        const isOwner = workspace.owner?.id === userId;
        const ability = this.policyAbilityFactory.createForUser(
            roles.flatMap(role => role.permissions)
        );

        return {
            id: workspace.id,
            name: workspace.name,
            slug: workspace.slug,
            avatar: workspace.avatar ?? null,
            isOwner,
            role: isOwner ? null : (roles[0]?.name ?? null),
            canConnect:
                isOwner ||
                ability.can(
                    ENUM_POLICY_ACTION.CREATE,
                    ENUM_POLICY_SUBJECT.CLIENT_CREDENTIAL
                ),
        };
    }

    private async store(key: string, value: string): Promise<void> {
        if (this.redisAvailable) {
            await this.redis.client.set(
                key,
                value,
                'PX',
                MCP_CONNECT_CODE_TTL_MS
            );
            return;
        }
        const now = Date.now();
        for (const [k, entry] of this.memoryCodes) {
            if (entry.expiresAt <= now) this.memoryCodes.delete(k);
        }
        this.memoryCodes.set(key, {
            value,
            expiresAt: now + MCP_CONNECT_CODE_TTL_MS,
        });
    }

    private async consume(code: string): Promise<IMcpConnectCode | null> {
        const key = this.key(code);
        let value: string | null;
        if (this.redisAvailable) {
            value = await this.redis.client.getdel(key);
        } else {
            const entry = this.memoryCodes.get(key);
            this.memoryCodes.delete(key);
            value = entry && entry.expiresAt > Date.now() ? entry.value : null;
        }
        return value ? (JSON.parse(value) as IMcpConnectCode) : null;
    }

    private hash(value: string): string {
        return createHash('sha256').update(value).digest('hex');
    }

    private key(code: string): string {
        return `mcp-connect:${this.hash(code)}`;
    }
}
