import { Entity, Enum, Property, Unique } from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { ENUM_AI_PROVIDER_KIND } from '../../enums/ai-provider.enum';
import { IAiProviderSettings } from '../../interfaces/ai-provider.interface';

export const AiProviderTableName = 'ai_providers';

/**
 * One AI provider added to this instance (instance-wide, never per workspace).
 * The same kind can be added more than once. Model settings point at a row by
 * its slug (`<slug>:<model>`), so the slug never changes after it is made.
 * Removing a provider deletes its row, key included.
 */
@Entity({ tableName: AiProviderTableName })
@Unique({ properties: ['slug'] })
export class AiProviderEntity extends DatabaseEntityBase {
    @Property({ type: 'varchar', length: 32 })
    slug!: string;

    @Property({ type: 'varchar', length: 80 })
    name!: string;

    @Enum({ items: () => ENUM_AI_PROVIDER_KIND, type: 'varchar', length: 30 })
    kind!: ENUM_AI_PROVIDER_KIND;

    /** The key sealed with SECRET_KEY (HelperEncryptionService.secretEncrypt). Never leaves the API except to the AI service. */
    @Property({ type: 'text', nullable: true, lazy: true, hidden: true })
    apiKey?: string;

    /** Last 4 characters of the key, to tell keys apart on the settings page. */
    @Property({ type: 'varchar', length: 4, nullable: true })
    keyLast4?: string;

    /** OPENAI_COMPATIBLE only. */
    @Property({ type: 'varchar', length: 300, nullable: true })
    baseUrl?: string;

    @Property({ type: 'jsonb', nullable: true })
    settings?: IAiProviderSettings;
}
