import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MessageTableName } from '@app/modules/conversation/repository/entities/message.entity';
import { CustomerFactEntity } from '../entities/customer-fact.entity';

@Injectable()
export class CustomerFactRepository extends DatabaseRepository<CustomerFactEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerFactEntity);
    }

    /** The conversation of each message a fact came from, by message id. */
    async conversationIdsOf(
        messageIds: string[]
    ): Promise<Map<string, string>> {
        if (!messageIds.length) return new Map();
        const rows: { id: string; conversation_id: string }[] = await this.em
            .getConnection()
            .execute(
                `SELECT id, conversation_id FROM ${MessageTableName} WHERE id IN (?)`,
                [messageIds]
            );
        return new Map(rows.map(r => [r.id, r.conversation_id]));
    }
}
