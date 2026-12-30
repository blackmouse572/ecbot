import {
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
    Rel,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { ChatbotEntity } from 'src/modules/chatbot/repository/entities/chatbot.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    ENUM_AGENT_LEARN_ERROR,
    ENUM_AGENT_LEARN_RUN_STATUS,
    ENUM_AGENT_LEARN_STEP,
} from '../../enums/agent-learn.enum';
import type {
    IAgentLearnDraft,
    IAgentLearnSource,
} from '../../interfaces/agent-learn.interface';

export const AgentLearnRunTableName = 'agent_learn_runs';

/**
 * The agent builder learning a shop from the channels its owner picked. It
 * runs in a queue job, so the owner can close the builder: the row is the
 * job's progress (status, step) and, once done, the draft the builder opens.
 * Chats are read and sent to apps/ai, never stored; the draft keeps only what
 * was learned, with the shop's own words as quotes. Kept AGENT_LEARN_KEEP_DAYS.
 */
@Entity({ tableName: AgentLearnRunTableName })
@Index({ properties: ['workspace', 'status'] })
// One run at a time per workspace, held by the database so two starts at
// once cannot both get in.
@Index({
    name: 'agent_learn_runs_one_active',
    expression: `create unique index "agent_learn_runs_one_active" on "agent_learn_runs" ("workspace_id") where "deleted" = false and "status" in ('QUEUED', 'RUNNING')`,
})
export class AgentLearnRunEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity, { deleteRule: 'cascade' })
    workspace: Rel<WorkspaceEntity>;

    @Enum(() => ENUM_AGENT_LEARN_RUN_STATUS)
    status: ENUM_AGENT_LEARN_RUN_STATUS;

    @Enum({ items: () => ENUM_AGENT_LEARN_STEP, nullable: true })
    step?: ENUM_AGENT_LEARN_STEP | null;

    /** The picked channels (account ids), in the owner's order. */
    @Property({ type: 'jsonb' })
    accountIds: string[];

    /** Chats read per channel, from the plan when the run started. */
    @Property({ type: 'int' })
    chatsPerChannel: number;

    @Property({ type: 'jsonb', nullable: true })
    sources?: IAgentLearnSource[] | null;

    /** Lazy: the list of runs never needs the draft. */
    @Property({ type: 'jsonb', nullable: true, lazy: true })
    draft?: IAgentLearnDraft | null;

    @Enum({ items: () => ENUM_AGENT_LEARN_ERROR, nullable: true })
    error?: ENUM_AGENT_LEARN_ERROR | null;

    @Property({ type: 'timestamptz', nullable: true })
    startedAt?: Date | null;

    @Property({ type: 'timestamptz', nullable: true })
    finishedAt?: Date | null;

    /** The agent name typed on the picker; the draft is created with it. */
    @Property({ type: 'varchar', length: 120, nullable: true })
    agentName?: string | null;

    /** The agent the builder made from this run's draft: opening the run again opens it. */
    @ManyToOne(() => ChatbotEntity, { nullable: true, deleteRule: 'set null' })
    chatbot?: Rel<ChatbotEntity> | null;
}
