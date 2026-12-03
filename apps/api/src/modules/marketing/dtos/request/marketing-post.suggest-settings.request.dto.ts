import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsBoolean,
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    IsUUID,
    Matches,
    Max,
    MaxLength,
    Min,
} from 'class-validator';
import {
    MARKETING_POST_MAX_ACCOUNTS,
    MARKETING_POST_SUGGEST_AVOID_MAX,
    MARKETING_POST_SUGGEST_MAX_PER_WEEK,
} from '../../constants/marketing-post.constant';
import { MARKETING_SETTINGS_TIME_PATTERN } from '../../constants/marketing-send.constant';
import { ENUM_MARKETING_POST_SUGGEST_SOURCE } from '../../enums/marketing-post.enum';

/** Cài đặt gợi ý: the whole form, saved at once. */
export class MarketingPostSuggestSettingsRequestDto {
    @ApiProperty({ description: 'Bot tự gợi ý bài mỗi tuần' })
    @IsBoolean()
    enabled: boolean;

    @ApiProperty({ example: 3, description: 'Số bài mỗi tuần' })
    @IsInt()
    @Min(1)
    @Max(MARKETING_POST_SUGGEST_MAX_PER_WEEK)
    perWeek: number;

    @ApiProperty({ example: '20:00', description: 'Giờ đăng, shop time' })
    @Matches(MARKETING_SETTINGS_TIME_PATTERN)
    time: string;

    @ApiProperty({
        type: [Number],
        example: [2, 4, 6],
        description: 'Ngày đăng: 1 Monday (T2) to 7 Sunday (CN)',
    })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(7)
    @IsInt({ each: true })
    @Min(1, { each: true })
    @Max(7, { each: true })
    days: number[];

    @ApiProperty({ type: [String], description: 'Đăng lên: the accounts' })
    @IsArray()
    @ArrayMaxSize(MARKETING_POST_MAX_ACCOUNTS)
    @IsUUID('all', { each: true })
    accountIds: string[];

    @ApiProperty({
        enum: ENUM_MARKETING_POST_SUGGEST_SOURCE,
        isArray: true,
        description: 'Lấy ý từ',
    })
    @IsArray()
    @IsEnum(ENUM_MARKETING_POST_SUGGEST_SOURCE, { each: true })
    sources: ENUM_MARKETING_POST_SUGGEST_SOURCE[];

    @ApiPropertyOptional({
        type: String,
        nullable: true,
        example: 'Giá của shop khác, cam kết trị khỏi mụn',
        description: 'Bot không được nhắc đến',
    })
    @IsOptional()
    @IsString()
    @MaxLength(MARKETING_POST_SUGGEST_AVOID_MAX)
    avoid?: string | null;
}
