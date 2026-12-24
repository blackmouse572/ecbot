import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CustomerArrivalEntity } from '../entities/customer-arrival.entity';

@Injectable()
export class CustomerArrivalRepository extends DatabaseRepository<CustomerArrivalEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerArrivalEntity);
    }

    /** The text of the Bài đăng post published as this post on a channel. */
    async postText(
        workspaceId: string,
        remoteId: string
    ): Promise<{ text: string; permalink: string | null } | undefined> {
        const [row]: { text: string; permalink: string | null }[] =
            await this.em.getConnection().execute(
                `
                SELECT p.text, t.permalink
                FROM marketing_post_targets t
                JOIN marketing_posts p ON p.id = t.post_id
                WHERE p.workspace_id = ? AND t.remote_id = ?
                    AND p.deleted_at IS NULL
                LIMIT 1
                `,
                [workspaceId, remoteId]
            );
        return row;
    }
}
