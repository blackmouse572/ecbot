import { ApiPropertyOptional } from '@nestjs/swagger';
import {
    ArrayMaxSize,
    IsArray,
    IsOptional,
    IsUrl,
    MaxLength,
} from 'class-validator';
import { MARKETING_PROFILE_LIMIT } from '../../constants/marketing-profile.constant';

const URL_OPTIONS = { protocols: ['http', 'https'], require_protocol: true };

export class MarketingProfileDraftRequestDto {
    @ApiPropertyOptional({
        example: 'https://gomlumi.vn',
        description: "The shop's web page or Facebook page",
    })
    @IsOptional()
    @IsUrl(URL_OPTIONS)
    @MaxLength(MARKETING_PROFILE_LIMIT.url)
    website?: string;

    @ApiPropertyOptional({
        type: [String],
        example: ['https://shopmay.vn'],
        description: "Competitors' pages, read once for Đối thủ",
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MARKETING_PROFILE_LIMIT.competitors)
    @IsUrl(URL_OPTIONS, { each: true })
    @MaxLength(MARKETING_PROFILE_LIMIT.url, { each: true })
    competitors?: string[];
}
