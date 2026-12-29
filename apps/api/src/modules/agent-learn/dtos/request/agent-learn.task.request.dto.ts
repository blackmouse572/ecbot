import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsEnum, IsUUID } from 'class-validator';
import { ENUM_AGENT_LEARN_PROCESS } from '../../constants/agent-learn.constant';

export class AgentLearnTaskRequestDto {
    @ApiProperty({ enum: ENUM_AGENT_LEARN_PROCESS, required: true })
    @IsDefined()
    @IsEnum(ENUM_AGENT_LEARN_PROCESS)
    jobName: ENUM_AGENT_LEARN_PROCESS;

    @ApiProperty({ type: String, required: true })
    @IsUUID()
    learnRunId: string;
}
