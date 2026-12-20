import { ApiProperty } from '@nestjs/swagger';
import {
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';
import { ENUM_HELPER_AVATAR_COLOR } from 'src/common/helper/enums/helper.enum';
import { WORKSPACE_SLUG_MAX_LENGTH } from '../../constants/workspace.constant';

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
        enum: ENUM_HELPER_AVATAR_COLOR,
        example: ENUM_HELPER_AVATAR_COLOR.BLUE,
        required: false,
        description:
            'Background colour of the system-generated avatar. Ignored when an image is uploaded.',
    })
    @IsOptional()
    @IsEnum(ENUM_HELPER_AVATAR_COLOR)
    avatarColor?: ENUM_HELPER_AVATAR_COLOR;
}
