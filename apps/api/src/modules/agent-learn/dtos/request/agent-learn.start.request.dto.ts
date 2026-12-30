import { ApiProperty } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    IsArray,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
} from 'class-validator';
import { AGENT_LEARN_MAX_SOURCES } from '../../constants/agent-learn.constant';

export class AgentLearnStartRequestDto {
    @ApiProperty({
        description:
            'Channels (account ids) to learn the shop from. Empty means the channel the builder was opened from.',
        type: [String],
        required: false,
        maxItems: AGENT_LEARN_MAX_SOURCES,
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(AGENT_LEARN_MAX_SOURCES)
    @IsUUID('all', { each: true })
    accountIds?: string[];

    @ApiProperty({
        description:
            'The channel the builder was opened from (quick create), used when no channel is picked',
        required: false,
    })
    @IsOptional()
    @IsUUID()
    fromAccountId?: string;

    @ApiProperty({
        description:
            'The agent name typed before learning; the draft agent is created with it',
        required: false,
        maxLength: 120,
        example: 'Linh',
    })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    agentName?: string;
}
