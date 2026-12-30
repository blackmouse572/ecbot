import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import {
    ENUM_AGENT_LEARN_ERROR,
    ENUM_AGENT_LEARN_RUN_STATUS,
    ENUM_AGENT_LEARN_STEP,
} from '../../enums/agent-learn.enum';
import type {
    IAgentLearnDraft,
    IAgentLearnSource,
} from '../../interfaces/agent-learn.interface';

export class AgentLearnRunResponseDto {
    @ApiProperty({ example: 'b9e8177f-bb23-4000-9471-19761dc6726e' })
    @Expose()
    id: string;

    @ApiProperty({ enum: ENUM_AGENT_LEARN_RUN_STATUS })
    @Expose()
    status: ENUM_AGENT_LEARN_RUN_STATUS;

    @ApiProperty({
        enum: ENUM_AGENT_LEARN_STEP,
        required: false,
        nullable: true,
        description: 'The step working now, or the last one reached',
    })
    @Expose()
    step?: ENUM_AGENT_LEARN_STEP | null;

    @ApiProperty({ type: [String] })
    @Expose()
    accountIds: string[];

    @ApiProperty({ example: 50 })
    @Expose()
    chatsPerChannel: number;

    @ApiProperty({
        description:
            'Each picked channel as read: name, platform, profile lines and chats kept, failed',
        required: false,
        nullable: true,
        type: 'array',
        items: { type: 'object' },
    })
    @Expose()
    sources?: IAgentLearnSource[] | null;

    @ApiProperty({
        description:
            'Only when DONE: answers, facts (value, quote, source, accountId, escalated), greeting',
        required: false,
        nullable: true,
        type: Object,
    })
    @Expose()
    draft?: IAgentLearnDraft | null;

    @ApiProperty({
        enum: ENUM_AGENT_LEARN_ERROR,
        required: false,
        nullable: true,
    })
    @Expose()
    error?: ENUM_AGENT_LEARN_ERROR | null;

    @ApiProperty({ required: false, nullable: true })
    @Expose()
    startedAt?: Date | null;

    @ApiProperty({ required: false, nullable: true })
    @Expose()
    finishedAt?: Date | null;

    @ApiProperty({
        type: String,
        required: false,
        nullable: true,
        description:
            "The agent made from this run's draft, null until the builder makes one or after it is deleted",
    })
    @Expose()
    chatbotId?: string | null;

    @ApiProperty({
        type: String,
        required: false,
        nullable: true,
        description: 'The agent name typed on the picker, if any',
    })
    @Expose()
    agentName?: string | null;

    @ApiProperty()
    @Expose()
    createdAt: Date;
}
