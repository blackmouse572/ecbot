import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CustomerFactEntity } from '../entities/customer-fact.entity';

@Injectable()
export class CustomerFactRepository extends DatabaseRepository<CustomerFactEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerFactEntity);
    }
}
