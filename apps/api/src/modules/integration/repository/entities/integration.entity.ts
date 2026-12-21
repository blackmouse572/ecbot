import {
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    ENUM_INTEGRATION_PROVIDER,
    ENUM_INTEGRATION_STATUS,
} from '../../enums/integration.enum';

export const IntegrationTableName = 'integrations';

/**
 * A workspace's connection to an outside app that works in the background
 * (a Telegram bot, a webhook). A null workspace is a platform integration,
 * used only by the admin bot.
 *
 * The partial unique indexes bind live rows only, so a soft-deleted row never
 * blocks a reconnect: one bot id across workspaces, one bot per provider and
 * workspace (webhooks excepted), one platform bot per provider.
 */
@Entity({ tableName: IntegrationTableName })
@Index({ properties: ['workspace'] })
@Index({
    name: 'integrations_provider_external_id_live',
    expression: `create unique index "integrations_provider_external_id_live" on "integrations" ("provider", "external_id") where "deleted" = false and "external_id" is not null`,
})
@Index({
    name: 'integrations_one_bot_per_workspace',
    expression: `create unique index "integrations_one_bot_per_workspace" on "integrations" ("workspace_id", "provider") where "deleted" = false and "provider" <> 'WEBHOOK'`,
})
@Index({
    name: 'integrations_one_platform_bot',
    expression: `create unique index "integrations_one_platform_bot" on "integrations" ("provider") where "deleted" = false and "workspace_id" is null`,
})
export class IntegrationEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity, {
        nullable: true,
        deleteRule: 'cascade',
    })
    workspace?: WorkspaceEntity;

    @Enum({ items: () => ENUM_INTEGRATION_PROVIDER })
    provider: ENUM_INTEGRATION_PROVIDER;

    @Property({ type: 'varchar', length: 255 })
    name: string;

    // For bots, the bot's id on the provider.
    @Property({ type: 'varchar', length: 255, nullable: true })
    externalId?: string;

    // Envelope-encrypted secret (bot token, webhook signing secret). Never
    // serialized: `hidden` keeps it out of JSON.stringify and toJSON.
    @Property({ type: 'text', hidden: true })
    credential: string;

    // Provider-specific settings, never secrets.
    @Property({ type: 'jsonb', default: '{}' })
    config: Record<string, unknown> = {};

    @Enum({
        items: () => ENUM_INTEGRATION_STATUS,
        default: ENUM_INTEGRATION_STATUS.ACTIVE,
    })
    status: ENUM_INTEGRATION_STATUS = ENUM_INTEGRATION_STATUS.ACTIVE;

    @Property({ type: 'timestamptz', nullable: true })
    failingSince?: Date;

    @Property({ type: 'text', nullable: true })
    lastError?: string;

    @Property({ type: 'timestamptz', nullable: true })
    lastSuccessAt?: Date;

    @Property({ type: 'timestamptz', nullable: true })
    disabledAt?: Date;
}
