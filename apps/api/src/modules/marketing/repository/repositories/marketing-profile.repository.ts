import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MarketingProfileEntity } from '../entities/marketing-profile.entity';

@Injectable()
export class MarketingProfileRepository extends DatabaseRepository<MarketingProfileEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingProfileEntity);
    }
}
