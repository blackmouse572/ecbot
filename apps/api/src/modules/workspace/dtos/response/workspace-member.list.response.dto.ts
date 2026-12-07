import { DatabaseDto } from '@app/common/database/dtos/database.dto';
import { RoleListResponseDto } from '@app/modules/role/dtos/response/role.list.response.dto';
import { UserShortResponseDto } from '@app/modules/user/dtos/response/user.short.response.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform, Type } from 'class-transformer';

export class WorkspaceMemberListResponseDto extends DatabaseDto {
    @ApiProperty({
        required: true,
        type: [String],
        description: 'Workspace ID',
    })
    workspace: string;

    @ApiProperty({
        required: true,
        type: UserShortResponseDto,
        description: 'The member user',
    })
    @Type(() => UserShortResponseDto)
    user: UserShortResponseDto;

    @ApiProperty({
        required: true,
        type: RoleListResponseDto,
    })
    @Type(() => RoleListResponseDto)
    role: RoleListResponseDto;

    @ApiProperty({
        required: true,
        type: Date,
        description: 'Timestamp the member joined the workspace',
    })
    joinedAt?: Date;

    // The user's last authenticated request, shown to their workspace on the
    // Đội ngũ list. The short user shape keeps presence out everywhere else.
    @ApiProperty({
        required: false,
        nullable: true,
        type: Date,
        description: "The member's last activity; null if they never signed in",
    })
    @Expose()
    @Transform(
        ({ obj }) =>
            (obj as { user?: { lastSeenAt?: Date | null } }).user?.lastSeenAt ??
            null,
        { toClassOnly: true }
    )
    lastActiveAt?: Date | null;
}
