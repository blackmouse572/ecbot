import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsEnum, IsUUID } from 'class-validator';
import { ENUM_MARKETING_POST_PROCESS } from '../enums/marketing-post.enum';

export class MarketingPostTaskDto {
    @ApiProperty({ enum: ENUM_MARKETING_POST_PROCESS, required: true })
    @IsDefined()
    @IsEnum(ENUM_MARKETING_POST_PROCESS)
    jobName: ENUM_MARKETING_POST_PROCESS;

    @ApiProperty({ required: true, description: 'The marketing_posts row' })
    @IsDefined()
    @IsUUID()
    postId: string;
}
