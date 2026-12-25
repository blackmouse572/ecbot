import { ApiProperty } from '@nestjs/swagger';
import {
    IsDateString,
    IsNotEmpty,
    IsString,
    Matches,
    MaxLength,
} from 'class-validator';
import { MARKETING_PROFILE_LIMIT } from '../../constants/marketing-profile.constant';

/** Dịp sắp tới: one date the shop wants a post for. */
export class MarketingPostOccasionRequestDto {
    @ApiProperty({ example: '2027-01-01', description: 'Shop time' })
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    @IsDateString({ strict: true })
    date: string;

    @ApiProperty({ example: 'Tết Dương lịch' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_PROFILE_LIMIT.name)
    name: string;
}
