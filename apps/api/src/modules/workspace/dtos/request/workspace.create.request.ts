import { ApiProperty } from '@nestjs/swagger';
import {
    IsEnum,
    IsIn,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';
import { BUSINESS_TYPE_IDS } from '@repo/agent-blueprint';
import { WORKSPACE_SLUG_MAX_LENGTH } from '../../constants/workspace.constant';
import {
    ENUM_WORKSPACE_ACQUISITION_SOURCE,
    ENUM_WORKSPACE_TEAM_SIZE,
} from '../../enums/workspace.enum';

export class WorkSpaceCreateRequestDto {
    @ApiProperty({
        example: 'My WorkSpace',
        maxLength: 255,
    })
    @IsString()
    @IsNotEmpty()
    @MinLength(1)
    @MaxLength(255)
    name: string;

    @ApiProperty({
        example: 'my-workspace',
        maxLength: WORKSPACE_SLUG_MAX_LENGTH,
        required: false,
    })
    @IsOptional()
    @IsString()
    @MaxLength(WORKSPACE_SLUG_MAX_LENGTH)
    slug?: string;

    @IsOptional()
    @IsString()
    @IsNotEmpty()
    @MinLength(1)
    @MaxLength(255)
    handler?: string;

    @ApiProperty({
        type: 'string',
        required: false,
        format: 'binary',
        description: 'Image file to upload',
    })
    @IsOptional()
    image?: string;

    @ApiProperty({
        example: 'aurora',
        required: false,
        maxLength: 64,
        description:
            'Seed of a system-generated avatar preset. Ignored when an image is uploaded.',
    })
    @IsOptional()
    @IsString()
    @MaxLength(64)
    avatarSeed?: string;

    @ApiProperty({
        enum: ENUM_WORKSPACE_TEAM_SIZE,
        required: false,
        description: 'How many people reply to customer messages.',
    })
    @IsOptional()
    @IsEnum(ENUM_WORKSPACE_TEAM_SIZE)
    teamSize?: ENUM_WORKSPACE_TEAM_SIZE;

    @ApiProperty({
        enum: ENUM_WORKSPACE_ACQUISITION_SOURCE,
        required: false,
        description: 'Where the owner heard about Ecbot.',
    })
    @IsOptional()
    @IsEnum(ENUM_WORKSPACE_ACQUISITION_SOURCE)
    acquisitionSource?: ENUM_WORKSPACE_ACQUISITION_SOURCE;

    @ApiProperty({
        enum: BUSINESS_TYPE_IDS,
        required: false,
        description:
            'Business type picked at sign-up; the first agent starts on its template.',
    })
    @IsOptional()
    @IsIn(BUSINESS_TYPE_IDS)
    businessType?: string;
}
