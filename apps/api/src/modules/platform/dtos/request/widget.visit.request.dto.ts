import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';
import {
    visitHost,
    visitPage,
    visitText,
} from '@app/modules/customer/utils/customer-arrival.util';

const CLICKS = ['google', 'facebook', 'tiktok'];

/**
 * The visitor's first page of the visit, as widget.js read it on the shop's
 * page. Visitor-supplied, so it is a label only: host names and a path,
 * never a full URL or other query parameters. A value that breaks that shape
 * is dropped here, never rejected, so a bad visit can't cost the message.
 */
export class WidgetVisitRequestDto {
    @ApiPropertyOptional({ example: 'lumicoffee.vn' })
    @IsOptional()
    @Transform(({ value }) => visitHost(value))
    @IsString()
    host?: string;

    @ApiPropertyOptional({ example: '/hop-qua-tet', maxLength: 500 })
    @IsOptional()
    @Transform(({ value }) => visitPage(value))
    @IsString()
    page?: string;

    @ApiPropertyOptional({
        description: 'The host of the site that sent the visitor.',
        example: 'www.google.com',
    })
    @IsOptional()
    @Transform(({ value }) => visitHost(value))
    @IsString()
    referrer?: string;

    @ApiPropertyOptional({ example: 'facebook', maxLength: 100 })
    @IsOptional()
    @Transform(({ value }) => visitText(value))
    @IsString()
    utmSource?: string;

    @ApiPropertyOptional({ example: 'cpc', maxLength: 100 })
    @IsOptional()
    @Transform(({ value }) => visitText(value))
    @IsString()
    utmMedium?: string;

    @ApiPropertyOptional({ example: 'tet-2027', maxLength: 100 })
    @IsOptional()
    @Transform(({ value }) => visitText(value))
    @IsString()
    utmCampaign?: string;

    @ApiPropertyOptional({
        enum: CLICKS,
        description: 'The ad platform whose click id was on the landing page.',
    })
    @IsOptional()
    @Transform(({ value }) => (CLICKS.includes(value) ? value : undefined))
    @IsString()
    click?: string;
}
