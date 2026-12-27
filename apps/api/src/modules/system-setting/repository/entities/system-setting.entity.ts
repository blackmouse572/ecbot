import { Entity, Property, Unique } from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';

export const SystemSettingTableName = 'system_settings';

/**
 * A value a super admin saved for one ENUM_SYSTEM_SETTING_KEY. No row means
 * the reading service uses its env, then its code default. Never holds a
 * secret: those stay in env and Secret Manager.
 */
@Entity({ tableName: SystemSettingTableName })
@Unique({ properties: ['key'] })
export class SystemSettingEntity extends DatabaseEntityBase {
    @Property({ type: 'varchar', length: 80 })
    key!: string;

    @Property({ type: 'jsonb' })
    value!: string | number | boolean;
}
