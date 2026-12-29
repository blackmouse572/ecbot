import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class EmailMarketingPostFailedDto {
    @ApiProperty({
        required: true,
        example: 'Lumi Threads, Lumi IG',
        description: 'The accounts the post did not go out on',
    })
    @IsString()
    @IsNotEmpty()
    accounts: string;

    @ApiProperty({
        required: true,
        description: 'The start of the post, so the reader knows which one',
    })
    @IsString()
    postText: string;

    @ApiProperty({
        required: true,
        example: '/lumi/marketing/posts?view=list&tab=FAILED',
        description: 'Path to the failed posts list',
    })
    @IsString()
    @IsNotEmpty()
    postsUrl: string;

    @ApiProperty({
        required: false,
        example: 'vi',
        description: 'Language to write the email in; English otherwise',
    })
    @IsOptional()
    @IsString()
    language?: string;
}
