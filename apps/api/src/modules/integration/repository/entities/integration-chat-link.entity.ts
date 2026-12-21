import {
    ArrayType,
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import { ENUM_INTEGRATION_CHAT_LINK_STATUS } from '../../enums/integration.enum';
import { IntegrationEntity } from './integration.entity';

export const IntegrationChatLinkTableName = 'integration_chat_links';

/**
 * One member's private chat, bound to one integration. Live rows are unique
 * per (integration, user) and per (integration, external chat).
 */
@Entity({ tableName: IntegrationChatLinkTableName })
@Index({ properties: ['integration'] })
@Index({
    name: 'integration_chat_links_user_live',
    expression: `create unique index "integration_chat_links_user_live" on "integration_chat_links" ("integration_id", "user_id") where "deleted" = false`,
})
@Index({
    name: 'integration_chat_links_chat_live',
    expression: `create unique index "integration_chat_links_chat_live" on "integration_chat_links" ("integration_id", "external_chat_id") where "deleted" = false`,
})
export class IntegrationChatLinkEntity extends DatabaseEntityBase {
    @ManyToOne(() => IntegrationEntity, { deleteRule: 'cascade' })
    integration: IntegrationEntity;

    @ManyToOne(() => UserEntity, { deleteRule: 'cascade' })
    user: UserEntity;

    @Property({ type: 'varchar', length: 255 })
    externalChatId: string;

    @Property({ type: 'varchar', length: 255, nullable: true })
    displayName?: string;

    @Enum({
        items: () => ENUM_INTEGRATION_CHAT_LINK_STATUS,
        default: ENUM_INTEGRATION_CHAT_LINK_STATUS.ACTIVE,
    })
    status: ENUM_INTEGRATION_CHAT_LINK_STATUS =
        ENUM_INTEGRATION_CHAT_LINK_STATUS.ACTIVE;

    // Workspace event types this member has muted on this chat.
    @Property({ type: new ArrayType(), default: '{}' })
    mutedEvents: string[] = [];
}
