import { UserMetaResponseDto } from '@app/modules/user/dtos/response/user.meta.response.dto';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import {
    ENUM_MARKETING_POST_ERROR,
    ENUM_MARKETING_POST_PLATFORM,
    ENUM_MARKETING_POST_SOURCE,
    ENUM_MARKETING_POST_STATUS,
    ENUM_MARKETING_POST_TARGET_STATUS,
} from '../../enums/marketing-post.enum';
import { IMarketingPostVariants } from '../../interfaces/marketing-post.interface';

export class MarketingPostTargetResponseDto {
    @Expose()
    @ApiProperty()
    accountId: string;

    @Expose()
    @ApiProperty()
    accountName: string;

    @Expose()
    @ApiProperty({ enum: ENUM_ACCOUNT_TYPE })
    accountType: ENUM_ACCOUNT_TYPE;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    accountAvatar: string | null;

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_POST_TARGET_STATUS })
    status: ENUM_MARKETING_POST_TARGET_STATUS;

    @Expose()
    @ApiPropertyOptional({
        nullable: true,
        type: String,
        description: 'Xem bài',
    })
    permalink: string | null;

    @Expose()
    @ApiPropertyOptional({
        nullable: true,
        type: String,
        description: "Why the channel refused the post, in the channel's words",
    })
    error: string | null;

    @Expose()
    @ApiPropertyOptional({
        nullable: true,
        enum: ENUM_MARKETING_POST_ERROR,
        description:
            'NEEDS_PERMISSION: offer Bật đăng bài. NOT_CONNECTED: connect again in Kênh. CHANNEL_NOT_SET: choose the Telegram channel. FAILED: Thử lại.',
    })
    errorCode: ENUM_MARKETING_POST_ERROR | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: Date })
    publishedAt: Date | null;
}

export class MarketingPostGetResponseDto {
    @Expose()
    @ApiProperty()
    id: string;

    @Expose()
    @ApiProperty()
    text: string;

    @Expose()
    @ApiProperty({ type: [String] })
    imageUrls: string[];

    @Expose()
    @ApiProperty({
        type: 'object',
        additionalProperties: { type: 'string' },
        example: { [ENUM_MARKETING_POST_PLATFORM.THREADS]: 'Tết này…' },
        description: 'The version per channel; a channel left out gets text',
    })
    variants: IMarketingPostVariants;

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_POST_STATUS })
    status: ENUM_MARKETING_POST_STATUS;

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_POST_SOURCE })
    source: ENUM_MARKETING_POST_SOURCE;

    @Expose()
    @ApiPropertyOptional({
        nullable: true,
        type: String,
        description: 'Gợi ý: why the bot suggested it',
    })
    reason: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: Date })
    scheduledAt: Date | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: Date })
    publishedAt: Date | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    createdById: string | null;

    @Expose()
    @ApiPropertyOptional({
        type: UserMetaResponseDto,
        description: 'Người tạo; none for a bot suggestion',
    })
    @Type(() => UserMetaResponseDto)
    createdBy?: UserMetaResponseDto;

    @Expose()
    @ApiProperty()
    createdAt: Date;

    @Expose()
    @ApiProperty({ type: [MarketingPostTargetResponseDto] })
    @Type(() => MarketingPostTargetResponseDto)
    targets: MarketingPostTargetResponseDto[];
}

/** How many posts sit in each Bài đăng tab. */
export class MarketingPostCountsResponseDto {
    @Expose()
    @ApiProperty()
    SUGGESTED: number;

    @Expose()
    @ApiProperty()
    DRAFT: number;

    @Expose()
    @ApiProperty()
    SCHEDULED: number;

    @Expose()
    @ApiProperty()
    PUBLISHING: number;

    @Expose()
    @ApiProperty()
    PUBLISHED: number;

    @Expose()
    @ApiProperty()
    FAILED: number;
}
