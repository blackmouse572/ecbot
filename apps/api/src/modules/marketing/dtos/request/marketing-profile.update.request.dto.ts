import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsDate,
    IsEnum,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';
import { MARKETING_PROFILE_LIMIT as L } from '../../constants/marketing-profile.constant';
import {
    ENUM_MARKETING_PROFILE_GAP,
    ENUM_MARKETING_PROFILE_SOURCE,
} from '../../enums/marketing-profile.enum';

const FORMALITY = ['casual', 'balanced', 'formal'];
const PERSONALITY = [
    'warm',
    'expert',
    'playful',
    'premium',
    'energetic',
    'calm',
];

export class MarketingProfileMessageRequestDto {
    @ApiProperty({ example: 'Bánh nướng mỗi sáng, không chất bảo quản' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(L.line)
    text: string;

    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_SOURCE })
    @IsEnum(ENUM_MARKETING_PROFILE_SOURCE)
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

export class MarketingProfilePillarRequestDto {
    @ApiProperty({ example: 'Món mới' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(L.name)
    name: string;

    @ApiProperty({ example: 40, description: 'Share of posts, in percent' })
    @IsInt()
    @Min(0)
    @Max(100)
    target: number;

    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_SOURCE })
    @IsEnum(ENUM_MARKETING_PROFILE_SOURCE)
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

export class MarketingProfileVoiceRequestDto {
    @ApiProperty({ type: [String], example: ['warm'] })
    @IsArray()
    @ArrayMaxSize(L.personality)
    @IsIn(PERSONALITY, { each: true })
    personality: string[];

    @ApiPropertyOptional({ nullable: true, enum: FORMALITY })
    @IsOptional()
    @IsIn(FORMALITY)
    formality: string | null;

    @ApiPropertyOptional({ nullable: true, type: String, example: 'em' })
    @IsOptional()
    @IsString()
    @MaxLength(L.word)
    addressSelf: string | null;

    @ApiPropertyOptional({ nullable: true, type: String, example: 'anh chị' })
    @IsOptional()
    @IsString()
    @MaxLength(L.word)
    addressCustomer: string | null;

    @ApiProperty()
    @IsBoolean()
    emoji: boolean;

    @ApiProperty({ type: [String], example: ['nóng hổi'] })
    @IsArray()
    @ArrayMaxSize(L.words)
    @IsString({ each: true })
    @MaxLength(L.word, { each: true })
    use: string[];

    @ApiProperty({ type: [String], example: ['quý khách'] })
    @IsArray()
    @ArrayMaxSize(L.words)
    @IsString({ each: true })
    @MaxLength(L.word, { each: true })
    avoid: string[];

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.sentence)
    right: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.sentence)
    wrong: string | null;

    @ApiProperty({ type: [String] })
    @IsArray()
    @ArrayMaxSize(L.samples)
    @IsString({ each: true })
    @MaxLength(L.sample, { each: true })
    samples: string[];
}

export class MarketingProfileFactsRequestDto {
    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.name)
    hotline: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.url)
    link: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.line)
    address: string | null;

    @ApiPropertyOptional({
        nullable: true,
        type: String,
        example: 'Giá của shop khác, cam kết trị khỏi mụn',
    })
    @IsOptional()
    @IsString()
    @MaxLength(L.sentence)
    neverMention: string | null;
}

export class MarketingProfileGapRequestDto {
    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_GAP })
    @IsEnum(ENUM_MARKETING_PROFILE_GAP)
    label: ENUM_MARKETING_PROFILE_GAP;

    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    @MaxLength(L.line)
    text: string;
}

export class MarketingProfileCompetitorRequestDto {
    @ApiProperty({ example: 'Tiệm bánh Mộc' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(L.name)
    name: string;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.url)
    url: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.line)
    promise: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.line)
    audience: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.line)
    price: string | null;

    @ApiPropertyOptional({ nullable: true, type: String })
    @IsOptional()
    @IsString()
    @MaxLength(L.line)
    delivery: string | null;

    @ApiPropertyOptional({ nullable: true, type: Date })
    @IsOptional()
    @Type(() => Date)
    @IsDate()
    readAt: Date | null;

    @ApiProperty({ type: [MarketingProfileGapRequestDto] })
    @IsArray()
    @ArrayMaxSize(L.gaps)
    @ValidateNested({ each: true })
    @Type(() => MarketingProfileGapRequestDto)
    gaps: MarketingProfileGapRequestDto[];

    @ApiProperty({ enum: ENUM_MARKETING_PROFILE_SOURCE })
    @IsEnum(ENUM_MARKETING_PROFILE_SOURCE)
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

export class MarketingProfileShopDateRequestDto {
    @ApiProperty({ example: 'Sinh nhật quán' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(L.name)
    name: string;

    @ApiProperty({ example: 1 })
    @IsInt()
    @Min(1)
    @Max(12)
    month: number;

    @ApiProperty({ example: 12 })
    @IsInt()
    @Min(1)
    @Max(31)
    day: number;

    @ApiPropertyOptional({
        nullable: true,
        type: Number,
        description: 'Set for a one-off date; null repeats every year',
    })
    @IsOptional()
    @IsInt()
    @Min(2000)
    @Max(2100)
    year: number | null;
}

/** Any part of the content profile; parts left out stay as they are. */
export class MarketingProfileUpdateRequestDto {
    @ApiPropertyOptional({ type: [MarketingProfileMessageRequestDto] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(L.messages)
    @ValidateNested({ each: true })
    @Type(() => MarketingProfileMessageRequestDto)
    messages?: MarketingProfileMessageRequestDto[];

    @ApiPropertyOptional({ type: [MarketingProfilePillarRequestDto] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(L.pillars)
    @ValidateNested({ each: true })
    @Type(() => MarketingProfilePillarRequestDto)
    pillars?: MarketingProfilePillarRequestDto[];

    @ApiPropertyOptional({ type: MarketingProfileVoiceRequestDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => MarketingProfileVoiceRequestDto)
    voice?: MarketingProfileVoiceRequestDto;

    @ApiPropertyOptional({ type: MarketingProfileFactsRequestDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => MarketingProfileFactsRequestDto)
    facts?: MarketingProfileFactsRequestDto;

    @ApiPropertyOptional({ type: [MarketingProfileCompetitorRequestDto] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(L.competitors)
    @ValidateNested({ each: true })
    @Type(() => MarketingProfileCompetitorRequestDto)
    competitors?: MarketingProfileCompetitorRequestDto[];

    @ApiPropertyOptional({ type: [MarketingProfileShopDateRequestDto] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(L.shopDates)
    @ValidateNested({ each: true })
    @Type(() => MarketingProfileShopDateRequestDto)
    shopDates?: MarketingProfileShopDateRequestDto[];
}
