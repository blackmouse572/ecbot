import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsDate,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    IsUrl,
    IsUUID,
    MaxLength,
} from 'class-validator';
import {
    MARKETING_POST_MAX_ACCOUNTS,
    MARKETING_POST_MAX_IMAGES,
    MARKETING_POST_MAX_TEXT_LENGTH,
} from '../../constants/marketing-post.constant';
import { ENUM_MARKETING_POST_PLATFORM } from '../../enums/marketing-post.enum';
import { IMarketingPostVariants } from '../../interfaces/marketing-post.interface';
import { IsMarketingPostVariants } from '../../validators/marketing-post-variants.validator';

/** Soạn bài: the post, where it goes, and when. Used to create and to edit. */
export class MarketingPostSaveRequestDto {
    @ApiProperty({
        example: 'Hộp quà Tết 3 món, đặt trước đến 31/12 giảm 15%.',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_POST_MAX_TEXT_LENGTH)
    text: string;

    @ApiPropertyOptional({ type: [String] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MARKETING_POST_MAX_IMAGES)
    @IsUrl({ protocols: ['https'], require_protocol: true }, { each: true })
    imageUrls?: string[];

    @ApiPropertyOptional({
        type: 'object',
        additionalProperties: { type: 'string' },
        example: { [ENUM_MARKETING_POST_PLATFORM.THREADS]: 'Tết này…' },
        description:
            'The version per channel (FACEBOOK, INSTAGRAM, THREADS, TELEGRAM). A channel left out gets text.',
    })
    @IsOptional()
    @IsObject()
    @IsMarketingPostVariants()
    variants?: IMarketingPostVariants;

    @ApiProperty({
        type: [String],
        description: 'The Pages and accounts to post to',
    })
    @IsArray()
    @ArrayMaxSize(MARKETING_POST_MAX_ACCOUNTS)
    @IsUUID('all', { each: true })
    accountIds: string[];

    @ApiPropertyOptional({
        type: Date,
        nullable: true,
        description: 'Lên lịch. Left out: Đăng ngay.',
    })
    @IsOptional()
    @Type(() => Date)
    @IsDate()
    publishAt?: Date | null;

    @ApiPropertyOptional({ description: 'Lưu nháp: keep it without posting' })
    @IsOptional()
    @IsBoolean()
    draft?: boolean;
}
