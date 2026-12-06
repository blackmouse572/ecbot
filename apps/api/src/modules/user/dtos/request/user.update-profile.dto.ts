import {
    ApiProperty,
    IntersectionType,
    PartialType,
    PickType,
} from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';
import { USER_PRESET_AVATAR_PATTERN } from 'src/modules/user/constants/user.constant';
import { UserCreateRequestDto } from 'src/modules/user/dtos/request/user.create.request.dto';

// Gender is optional: sign-up never asks for it, so most users have none.
export class UserUpdateProfileRequestDto extends IntersectionType(
    PickType(UserCreateRequestDto, ['name', 'country', 'image'] as const),
    PartialType(PickType(UserCreateRequestDto, ['gender'] as const))
) {
    @ApiProperty({
        example:
            'https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=dbeafe&shapeColor=1d4ed8',
        required: false,
        description:
            'A preset avatar from the app (DiceBear thumbs). Send an `image` file to upload your own.',
    })
    @IsOptional()
    @IsString()
    @Matches(USER_PRESET_AVATAR_PATTERN)
    avatar?: string;
}
