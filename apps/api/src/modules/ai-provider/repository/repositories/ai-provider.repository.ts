import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DatabaseRepository } from 'src/common/database/bases/database.repository';
import { AiProviderEntity } from '../entities/ai-provider.entity';

@Injectable()
export class AiProviderRepository extends DatabaseRepository<AiProviderEntity> {
    constructor(em: EntityManager) {
        super(em, AiProviderEntity);
    }

    /** Every added provider, oldest first (the order jobs are filled in). */
    async findAllOrdered(): Promise<AiProviderEntity[]> {
        return this.find({ deleted: false }, { orderBy: { createdAt: 'ASC' } });
    }

    /** Same, with the sealed keys loaded (for the AI service only). */
    async findAllWithKeys(): Promise<AiProviderEntity[]> {
        return this.find(
            { deleted: false },
            { orderBy: { createdAt: 'ASC' }, populate: ['apiKey'] }
        );
    }

    async findBySlug(slug: string): Promise<AiProviderEntity | null> {
        return this.findOne({ slug, deleted: false });
    }

    async findOneWithKey(id: string): Promise<AiProviderEntity | null> {
        return this.findOne({ id, deleted: false }, { populate: ['apiKey'] });
    }

    async slugsLike(prefix: string): Promise<string[]> {
        const rows = await this.find({ slug: { $like: `${prefix}%` } });

        return rows.map(row => row.slug);
    }
}
