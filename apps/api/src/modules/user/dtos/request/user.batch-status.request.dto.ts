import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { ENUM_USER_STATUS } from 'src/modules/user/enums/user.enum';

export class UserBatchStatusRequestDto extends BatchIdsRequestDto {
    @ApiProperty({
        required: true,
        enum: ENUM_USER_STATUS,
        example: ENUM_USER_STATUS.BLOCKED,
    })
    @IsEnum(ENUM_USER_STATUS)
    status: ENUM_USER_STATUS;
}
