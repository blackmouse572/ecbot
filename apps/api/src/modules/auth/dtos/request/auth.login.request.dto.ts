import { ApiProperty } from '@nestjs/swagger';
import {
    IsBoolean,
    IsEmail,
    IsNotEmpty,
    IsOptional,
    IsString,
} from 'class-validator';

export class AuthLoginRequestDto {
    @ApiProperty({
        required: true,
        example: 'jane.doe@example.com',
    })
    @IsString()
    @IsNotEmpty()
    @IsEmail()
    email: string;

    @ApiProperty({
        description: 'string password',
        required: true,
        example: 'rJMss9bO7J',
    })
    @IsString()
    @IsNotEmpty()
    password: string;

    // Login has no Turnstile check. The field stays so clients that still
    // send a token (older app tabs, admin) are not rejected as unknown keys.
    @ApiProperty({
        required: false,
        deprecated: true,
        description: 'Ignored. Login no longer checks Turnstile.',
    })
    @IsOptional()
    @IsString()
    turnstileToken?: string;

    @ApiProperty({
        required: false,
        default: false,
        description:
            'Keep the session across browser restarts (persistent refresh-token cookie) instead of ending it when the browser closes',
    })
    @IsOptional()
    @IsBoolean()
    rememberMe?: boolean;
}
