import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import {
    ENUM_MARKETING_PROFILE_DRAFT_STATUS,
    ENUM_MARKETING_PROFILE_GAP,
    ENUM_MARKETING_PROFILE_SOURCE,
} from '../../enums/marketing-profile.enum';

export class MarketingProfileMessageResponseDto {
    @Expose()
    @ApiProperty()
    text: string;

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_SOURCE })
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

export class MarketingProfilePillarResponseDto {
    @Expose()
    @ApiProperty()
    name: string;

    @Expose()
    @ApiProperty({ description: 'Mục tiêu, percent' })
    target: number;

    @Expose()
    @ApiProperty({ description: '30 ngày qua: posts filed under it' })
    posts: number;

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_SOURCE })
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

export class MarketingProfileVoiceResponseDto {
    @Expose()
    @ApiProperty({ type: [String] })
    personality: string[];

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    formality: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    addressSelf: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    addressCustomer: string | null;

    @Expose()
    @ApiProperty()
    emoji: boolean;

    @Expose()
    @ApiProperty({ type: [String] })
    use: string[];

    @Expose()
    @ApiProperty({ type: [String] })
    avoid: string[];

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    right: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    wrong: string | null;

    @Expose()
    @ApiProperty({ type: [String] })
    samples: string[];
}

export class MarketingProfileFactsResponseDto {
    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    hotline: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    link: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    address: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    neverMention: string | null;
}

export class MarketingProfileGapResponseDto {
    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_GAP })
    label: ENUM_MARKETING_PROFILE_GAP;

    @Expose()
    @ApiProperty()
    text: string;
}

export class MarketingProfileCompetitorResponseDto {
    @Expose()
    @ApiProperty()
    name: string;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    url: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    promise: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    audience: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    price: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    delivery: string | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: Date })
    readAt: Date | null;

    @Expose()
    @Type(() => MarketingProfileGapResponseDto)
    @ApiProperty({ type: [MarketingProfileGapResponseDto] })
    gaps: MarketingProfileGapResponseDto[];

    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_SOURCE })
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

export class MarketingProfileShopDateResponseDto {
    @Expose()
    @ApiProperty()
    name: string;

    @Expose()
    @ApiProperty()
    month: number;

    @Expose()
    @ApiProperty()
    day: number;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: Number })
    year: number | null;
}

export class MarketingProfileDraftFilledResponseDto {
    @Expose()
    @ApiProperty()
    messages: number;

    @Expose()
    @ApiProperty()
    pillars: number;

    @Expose()
    @ApiProperty({ description: 'Words to use and avoid' })
    voice: number;

    @Expose()
    @ApiProperty()
    competitors: number;
}

/** The last AI soạn hồ sơ run, for the page to follow. */
export class MarketingProfileDraftResponseDto {
    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_DRAFT_STATUS })
    status: ENUM_MARKETING_PROFILE_DRAFT_STATUS;

    @Expose()
    @ApiProperty()
    startedAt: Date;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: Date })
    finishedAt: Date | null;

    @Expose()
    @ApiPropertyOptional({ nullable: true, type: String })
    website: string | null;

    @Expose()
    @ApiProperty({ type: [String] })
    competitors: string[];

    @Expose()
    @Type(() => MarketingProfileDraftFilledResponseDto)
    @ApiPropertyOptional({
        nullable: true,
        type: MarketingProfileDraftFilledResponseDto,
        description: 'Items the AI filled in, per part; null until done',
    })
    filled: MarketingProfileDraftFilledResponseDto | null;
}

/** The content profile the Bài đăng tabs edit. */
export class MarketingProfileGetResponseDto {
    @Expose()
    @Type(() => MarketingProfileMessageResponseDto)
    @ApiProperty({ type: [MarketingProfileMessageResponseDto] })
    messages: MarketingProfileMessageResponseDto[];

    @Expose()
    @Type(() => MarketingProfilePillarResponseDto)
    @ApiProperty({ type: [MarketingProfilePillarResponseDto] })
    pillars: MarketingProfilePillarResponseDto[];

    @Expose()
    @Type(() => MarketingProfileVoiceResponseDto)
    @ApiPropertyOptional({
        nullable: true,
        type: MarketingProfileVoiceResponseDto,
        description:
            'Saved voice, else read from the agent (voiceFromAgent), else null',
    })
    voice: MarketingProfileVoiceResponseDto | null;

    @Expose()
    @ApiPropertyOptional({
        nullable: true,
        type: String,
        description: 'The agent whose voice fills in until the shop saves one',
    })
    voiceFromAgent: string | null;

    @Expose()
    @Type(() => MarketingProfileFactsResponseDto)
    @ApiPropertyOptional({
        nullable: true,
        type: MarketingProfileFactsResponseDto,
    })
    facts: MarketingProfileFactsResponseDto | null;

    @Expose()
    @Type(() => MarketingProfileCompetitorResponseDto)
    @ApiProperty({ type: [MarketingProfileCompetitorResponseDto] })
    competitors: MarketingProfileCompetitorResponseDto[];

    @Expose()
    @Type(() => MarketingProfileShopDateResponseDto)
    @ApiProperty({ type: [MarketingProfileShopDateResponseDto] })
    shopDates: MarketingProfileShopDateResponseDto[];

    @Expose()
    @Type(() => MarketingProfileDraftResponseDto)
    @ApiPropertyOptional({
        nullable: true,
        type: MarketingProfileDraftResponseDto,
        description: 'The last AI soạn hồ sơ run; null when none ran',
    })
    draft: MarketingProfileDraftResponseDto | null;
}
