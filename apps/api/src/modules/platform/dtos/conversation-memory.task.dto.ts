import { ApiProperty } from '@nestjs/swagger';
import {
    IsBoolean,
    IsDefined,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUUID,
    ValidateIf,
} from 'class-validator';
import { ENUM_CONVERSATION_MEMORY_PROCESS } from '../constants/conversation-memory.constant';

export class ConversationMemoryTaskDto {
    @ApiProperty({ enum: ENUM_CONVERSATION_MEMORY_PROCESS, required: true })
    @IsDefined()
    @IsEnum(ENUM_CONVERSATION_MEMORY_PROCESS)
    jobName: ENUM_CONVERSATION_MEMORY_PROCESS;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    conversationId: string;

    /** The summary's cursor when queued; none before the first summary. */
    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    fromMessageId?: string;

    /** The last message to fold into the summary (summarize only). */
    @ApiProperty({ required: false })
    @ValidateIf(
        (o: ConversationMemoryTaskDto) =>
            o.jobName === ENUM_CONVERSATION_MEMORY_PROCESS.SUMMARIZE
    )
    @IsDefined()
    @IsUUID()
    untilMessageId?: string;

    /** handoff_brief: send the handoff email with the brief once written. */
    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    email?: boolean;

    /** handoff_brief: the handoff's workspace, reason and notice language. */
    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    workspaceId?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    reason?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    language?: string;
}
