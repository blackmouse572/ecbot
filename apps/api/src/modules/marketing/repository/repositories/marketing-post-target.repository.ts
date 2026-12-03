import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MarketingPostTargetEntity } from '../entities/marketing-post-target.entity';

@Injectable()
export class MarketingPostTargetRepository extends DatabaseRepository<MarketingPostTargetEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingPostTargetEntity);
    }
}
