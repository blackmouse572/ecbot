import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { ENUM_ACCOUNT_STATUS } from '../../enums/account.enum';

export class AccountBatchStatusRequestDto extends BatchIdsRequestDto {
    @ApiProperty({
        required: true,
        enum: ENUM_ACCOUNT_STATUS,
        example: ENUM_ACCOUNT_STATUS.INACTIVE,
    })
    @IsEnum(ENUM_ACCOUNT_STATUS)
    status: ENUM_ACCOUNT_STATUS;
}
