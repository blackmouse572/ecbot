import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * The visitor's first page of the visit, as widget.js read it on the shop's
 * page. Visitor-supplied, so it is a label only: host names and a path,
 * never a full URL or other query parameters.
 */
export class WidgetVisitRequestDto {
    @ApiPropertyOptional({ example: 'lumicoffee.vn' })
    @IsOptional()
    @IsString()
    @MaxLength(255)
    host?: string;

    @ApiPropertyOptional({ example: '/hop-qua-tet' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    page?: string;

    @ApiPropertyOptional({
        description: 'The host of the site that sent the visitor.',
        example: 'www.google.com',
    })
    @IsOptional()
    @IsString()
    @MaxLength(255)
    referrer?: string;

    @ApiPropertyOptional({ example: 'facebook' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    utmSource?: string;

    @ApiPropertyOptional({ example: 'cpc' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    utmMedium?: string;

    @ApiPropertyOptional({ example: 'tet-2027' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    utmCampaign?: string;

    @ApiPropertyOptional({
        enum: ['google', 'facebook', 'tiktok'],
        description: 'The ad platform whose click id was on the landing page.',
    })
    @IsOptional()
    @IsIn(['google', 'facebook', 'tiktok'])
    click?: string;
}
