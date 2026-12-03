import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { ENUM_MARKETING_POST_SUGGEST_SOURCE } from '../../enums/marketing-post.enum';

/** Cài đặt gợi ý; the defaults until the shop saves it. */
export class MarketingPostSuggestSettingsResponseDto {
    @Expose()
    @ApiProperty()
    enabled: boolean;

    @Expose()
    @ApiProperty({ example: 3 })
    perWeek: number;

    @Expose()
    @ApiProperty({ example: '20:00' })
    time: string;

    @Expose()
    @ApiProperty({
        type: [Number],
        example: [2, 4, 6],
        description: '1 Monday to 7 Sunday',
    })
    days: number[];

    @Expose()
    @ApiProperty({ type: [String] })
    accountIds: string[];

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_POST_SUGGEST_SOURCE, isArray: true })
    sources: ENUM_MARKETING_POST_SUGGEST_SOURCE[];

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    avoid: string | null;
}
