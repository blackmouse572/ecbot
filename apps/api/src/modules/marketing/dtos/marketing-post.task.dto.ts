import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsEnum, IsUUID, ValidateIf } from 'class-validator';
import { ENUM_MARKETING_POST_PROCESS } from '../enums/marketing-post.enum';

export class MarketingPostTaskDto {
    @ApiProperty({ enum: ENUM_MARKETING_POST_PROCESS, required: true })
    @IsDefined()
    @IsEnum(ENUM_MARKETING_POST_PROCESS)
    jobName: ENUM_MARKETING_POST_PROCESS;

    @ApiPropertyOptional({ description: 'PUBLISH: the marketing_posts row' })
    @ValidateIf(
        (dto: MarketingPostTaskDto) =>
            dto.jobName === ENUM_MARKETING_POST_PROCESS.PUBLISH
    )
    @IsUUID()
    postId?: string;

    @ApiPropertyOptional({
        description: 'SUGGEST and PROFILE_DRAFT: the workspace',
    })
    @ValidateIf(
        (dto: MarketingPostTaskDto) =>
            dto.jobName === ENUM_MARKETING_POST_PROCESS.SUGGEST ||
            dto.jobName === ENUM_MARKETING_POST_PROCESS.PROFILE_DRAFT
    )
    @IsUUID()
    workspaceId?: string;
}
