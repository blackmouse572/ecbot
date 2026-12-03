import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class EmailWelcomeDto {
    // Set by sign-up so the delayed task can skip shops that already connected a channel.
    @ApiProperty({ required: false, example: 'b3f1c2d4-...' })
    @IsOptional()
    @IsString()
    userId?: string;

    @ApiProperty({ required: false, example: 'vi' })
    @IsOptional()
    @IsString()
    language?: string;
}
