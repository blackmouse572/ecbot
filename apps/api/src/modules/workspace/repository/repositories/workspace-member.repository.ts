import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { WorkspaceMemberEntity } from '../entities/workspace-member.entity';

@Injectable()
export class WorkspaceMemberRepository extends DatabaseRepository<WorkspaceMemberEntity> {
    constructor(em: EntityManager) {
        super(em, WorkspaceMemberEntity);
    }

    // Method to find active members of a workspace
    async findActiveByWorkspace(workspaceId: string) {
        return this.find(
            { workspace: workspaceId, isActive: true },
            { populate: ['user', 'role', 'workspace'] }
        );
    }

    // Method to find member by workspace and user
    async findByWorkspaceAndUser(workspaceId: string, userId: string) {
        return this.findOne(
            { workspace: workspaceId, user: userId },
            { populate: ['user', 'role', 'workspace'] }
        );
    }

    // Method to find all workspaces for a user
    async findWorkspacesByUser(userId: string) {
        return this.find(
            { user: userId, isActive: true },
            { populate: ['workspace', 'role'] }
        );
    }

    /** Distinct active members: a user holding several roles takes one seat. */
    async countSeatsByWorkspace(workspaceId: string): Promise<number> {
        return this.em
            .createQueryBuilder(WorkspaceMemberEntity, 'm')
            .where({ workspace: workspaceId, isActive: true, deleted: false })
            .getCount('user', true);
    }

    /** Active members holding each role, for a page of roles in one query. */
    async countByRoles(
        workspaceId: string,
        roleIds: string[]
    ): Promise<Map<string, number>> {
        if (roleIds.length === 0) return new Map();

        const rows: { role: string; count: string }[] = await this.em
            .getConnection()
            .execute(
                `
                SELECT m.role_id AS role, COUNT(DISTINCT m.user_id) AS count
                FROM workspace_members m
                WHERE m.workspace_id = ?
                    AND m.role_id IN (?)
                    AND m.is_active = true
                    AND m.deleted = false
                GROUP BY m.role_id
                `,
                [workspaceId, roleIds]
            );

        return new Map(rows.map(row => [row.role, Number(row.count)]));
    }
}
