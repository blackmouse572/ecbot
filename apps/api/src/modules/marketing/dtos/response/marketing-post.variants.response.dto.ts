import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { ENUM_MARKETING_POST_PLATFORM } from '../../enums/marketing-post.enum';
import { IMarketingPostVariants } from '../../interfaces/marketing-post.interface';

export class MarketingPostVariantsResponseDto {
    @ApiProperty({
        description:
            'One version per channel the AI wrote; a failed channel is left out.',
        example: {
            [ENUM_MARKETING_POST_PLATFORM.FACEBOOK]:
                'Hộp quà Tết 3 món đang giảm 15%...',
        },
    })
    @Expose()
    variants: IMarketingPostVariants;
}
