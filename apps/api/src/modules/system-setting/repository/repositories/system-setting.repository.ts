import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DatabaseRepository } from 'src/common/database/bases/database.repository';
import { SystemSettingEntity } from '../entities/system-setting.entity';

@Injectable()
export class SystemSettingRepository extends DatabaseRepository<SystemSettingEntity> {
    constructor(em: EntityManager) {
        super(em, SystemSettingEntity);
    }

    async findAll(): Promise<SystemSettingEntity[]> {
        return this.find({ deleted: false }, { populate: ['updatedBy'] });
    }

    async findByKey(key: string): Promise<SystemSettingEntity | null> {
        return this.findOne({ key, deleted: false });
    }
}
