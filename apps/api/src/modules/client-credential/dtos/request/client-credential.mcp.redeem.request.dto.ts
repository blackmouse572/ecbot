import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ClientCredentialMcpRedeemRequestDto {
    @ApiProperty({
        description: 'The one-time code the consent page received',
        example: 'Hq3v0m4G5xYw2pJk9TzL1sR8uE6nA5dBcF7iO0aZyXw',
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(200)
    code: string;

    @ApiProperty({
        description: 'The consent handle the code was issued for',
        example: 'q7Yz0c3pBv2Jx9mK4tR1sW8uE6nA5dLh',
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(200)
    handle: string;
}
