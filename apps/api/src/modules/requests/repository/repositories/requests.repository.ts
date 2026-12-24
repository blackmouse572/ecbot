import { EntityManager, EntityRepository } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { RequestEntity } from '../entities/requests.entity';

@Injectable()
export class RequestRepository extends EntityRepository<RequestEntity> {
    constructor(em: EntityManager) {
        super(em, RequestEntity);
    }

    /** Writes a changed request, so services never reach for the EntityManager. */
    async save(request: RequestEntity): Promise<RequestEntity> {
        await this.em.persistAndFlush(request);
        return request;
    }
}
