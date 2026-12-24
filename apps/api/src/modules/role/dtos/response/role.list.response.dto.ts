import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { RoleGetResponseDto } from 'src/modules/role/dtos/response/role.get.response.dto';

// Keeps the description: the role list shows it under each shop role's name.
export class RoleListResponseDto extends OmitType(RoleGetResponseDto, [
    'permissions',
] as const) {
    @ApiProperty({
        description: 'count of permissions',
        required: true,
    })
    @Expose()
    @Transform(({ value }) => value?.length ?? 0)
    permissions: number;
}
