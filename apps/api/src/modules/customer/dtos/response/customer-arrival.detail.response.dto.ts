import { ApiPropertyOptional } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** What an arrival keeps beyond its label; only the fields of its kind. */
export class CustomerArrivalDetailResponseDto {
    @Expose()
    @ApiPropertyOptional({ description: 'AD: the Meta ad id.' })
    adId?: string;

    @Expose()
    @ApiPropertyOptional({ description: "AD: the ad's picture." })
    photoUrl?: string;

    @Expose()
    @ApiPropertyOptional({ description: "AD: the ad's video." })
    videoUrl?: string;

    @Expose()
    @ApiPropertyOptional({ description: 'AD: the catalog product it shows.' })
    productId?: string;

    @Expose()
    @ApiPropertyOptional({
        description:
            'AD: the post the ad promotes. POST: the post replied under.',
    })
    postId?: string;

    @Expose()
    @ApiPropertyOptional({ description: 'AD or POST: a link to it.' })
    url?: string;

    @Expose()
    @ApiPropertyOptional({ description: "WEBSITE: the shop's site." })
    host?: string;

    @Expose()
    @ApiPropertyOptional({ description: 'WEBSITE: the page path.' })
    page?: string;

    @Expose()
    @ApiPropertyOptional({
        description:
            'WEBSITE: who sent the visitor: google, facebook, instagram, tiktok, shopee, lazada, zalo, youtube, threads, bing, coccoc, another host, or direct.',
    })
    from?: string;

    @Expose()
    @ApiPropertyOptional({ description: 'WEBSITE: a paid click.' })
    paid?: boolean;

    @Expose()
    @ApiPropertyOptional()
    utmSource?: string;

    @Expose()
    @ApiPropertyOptional()
    utmMedium?: string;

    @Expose()
    @ApiPropertyOptional()
    utmCampaign?: string;

    @Expose()
    @ApiPropertyOptional({ enum: ['reply', 'mention'] })
    story?: 'reply' | 'mention';
}
