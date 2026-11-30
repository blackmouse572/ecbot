import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';
import { MARKETING_AUDIENCE_MAX_EXCLUDED } from '../../constants/marketing-audience.constant';
import { MarketingAudienceRequestDto } from './marketing-audience.request.dto';

/**
 * An audience for a send: a preset or conditions, less who the shop
 * unticked, or only who the shop ticked again after unticking everyone.
 */
export class MarketingAudiencePreviewRequestDto extends MarketingAudienceRequestDto {
    @ApiPropertyOptional({
        type: [String],
        description:
            'Customers the shop unticked; they get nothing from this send',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MARKETING_AUDIENCE_MAX_EXCLUDED)
    @IsUUID('all', { each: true })
    excludedCustomerIds?: string[];

    @ApiPropertyOptional({
        type: [String],
        description:
            'After unticking everyone, the customers the shop ticked again; only they get this send. Not with excludedCustomerIds',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MARKETING_AUDIENCE_MAX_EXCLUDED)
    @IsUUID('all', { each: true })
    onlyCustomerIds?: string[];
}
