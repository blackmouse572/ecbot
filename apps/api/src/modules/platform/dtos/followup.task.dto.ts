import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsDefined,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUUID,
} from 'class-validator';
import { ENUM_FOLLOWUP_PROCESS } from '../constants/followup.constant';

export class FollowupTaskDto {
    @ApiProperty({ enum: ENUM_FOLLOWUP_PROCESS, required: true })
    @IsDefined()
    @IsEnum(ENUM_FOLLOWUP_PROCESS)
    jobName: ENUM_FOLLOWUP_PROCESS;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    conversationId: string;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    chatbotId: string;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    userId: string;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    providerId: string;

    /**
     * Absent for an anonymous channel sender (API channel, website widget
     * before the visitor shares anything) — apps/ai accepts None. The empty
     * string is what the older scheduler sent for those; normalising it keeps
     * already-queued retries firing instead of 422-ing until Cloud Tasks drops
     * them and the row stays SCHEDULED forever.
     */
    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsUUID()
    customerId?: string;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsUUID()
    contactPointId?: string;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    prompt: string;

    @ApiProperty({ required: true })
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    reason: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    triggerMessageId?: string;

    /** Optional: tasks enqueued before followup logging shipped have no row. */
    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    followupId?: string;
}
