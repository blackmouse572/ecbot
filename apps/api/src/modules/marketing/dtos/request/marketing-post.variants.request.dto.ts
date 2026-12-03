import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsDefined,
    IsEnum,
    IsIn,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
    ValidateIf,
} from 'class-validator';
import {
    MARKETING_DRAFT_LANGUAGES,
    MarketingDraftLanguage,
} from '../../constants/marketing-draft.constant';
import { MARKETING_POST_MAX_TEXT_LENGTH } from '../../constants/marketing-post.constant';
import {
    ENUM_MARKETING_DRAFT_REWRITE,
    ENUM_MARKETING_DRAFT_TONE,
} from '../../enums/marketing-draft.enum';
import { ENUM_MARKETING_POST_PLATFORM } from '../../enums/marketing-post.enum';

/** What Soạn bài asks the AI to rewrite for each channel. */
export class MarketingPostVariantsRequestDto {
    @ApiProperty({ example: 'Hộp quà Tết 3 món giảm 15% đến 31/12' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_POST_MAX_TEXT_LENGTH)
    text: string;

    @ApiProperty({
        enum: ENUM_MARKETING_POST_PLATFORM,
        isArray: true,
        example: [ENUM_MARKETING_POST_PLATFORM.FACEBOOK],
    })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(Object.keys(ENUM_MARKETING_POST_PLATFORM).length)
    @IsEnum(ENUM_MARKETING_POST_PLATFORM, { each: true })
    platforms: ENUM_MARKETING_POST_PLATFORM[];

    @ApiPropertyOptional({
        description:
            "Sửa bản này: the channel's current version, which `rewrite` works on. Needed with `rewrite`.",
    })
    @ValidateIf(
        (dto: MarketingPostVariantsRequestDto) =>
            dto.rewrite !== undefined || dto.previous !== undefined
    )
    // IsDefined runs even under the pipe's skipUndefinedProperties.
    @IsDefined()
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_POST_MAX_TEXT_LENGTH)
    previous?: string;

    @ApiPropertyOptional({ enum: ENUM_MARKETING_DRAFT_REWRITE })
    @IsOptional()
    @IsEnum(ENUM_MARKETING_DRAFT_REWRITE)
    rewrite?: ENUM_MARKETING_DRAFT_REWRITE;

    @ApiPropertyOptional({
        enum: ENUM_MARKETING_DRAFT_TONE,
        default: ENUM_MARKETING_DRAFT_TONE.FRIENDLY,
    })
    @IsOptional()
    @IsEnum(ENUM_MARKETING_DRAFT_TONE)
    tone?: ENUM_MARKETING_DRAFT_TONE;

    @ApiPropertyOptional({ enum: MARKETING_DRAFT_LANGUAGES, default: 'vi' })
    @IsOptional()
    @IsIn(MARKETING_DRAFT_LANGUAGES)
    language?: MarketingDraftLanguage;
}
