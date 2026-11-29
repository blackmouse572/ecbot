import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    MaxLength,
} from 'class-validator';
import {
    MARKETING_BUTTON_LABEL_MAX,
    MARKETING_SEND_MAX_TEXT_LENGTH,
} from '../../constants/marketing-send.constant';

/** A button under a message: `url` opens a link, `reply` sends a message back. */
export class MarketingButtonRequestDto {
    @ApiProperty({ example: 'Nhận mã', maxLength: MARKETING_BUTTON_LABEL_MAX })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_BUTTON_LABEL_MAX)
    label: string;

    @ApiPropertyOptional({ description: 'Mở link. Give this or reply.' })
    @IsOptional()
    @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
    url?: string;

    @ApiPropertyOptional({
        description: 'Gửi tin tiếp: what the bot sends when tapped.',
    })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_SEND_MAX_TEXT_LENGTH)
    reply?: string;
}
