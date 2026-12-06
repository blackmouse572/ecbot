import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { BatchIdsRequestDto } from '@app/common/batch/dtos/batch.request.dto';
import { ENUM_WORKSPACE_STATUS } from '../../enums/workspace.enum';

export class WorkspaceBatchStatusRequestDto extends BatchIdsRequestDto {
    @ApiProperty({
        enum: ENUM_WORKSPACE_STATUS,
        example: ENUM_WORKSPACE_STATUS.SUSPENDED,
    })
    @IsEnum(ENUM_WORKSPACE_STATUS)
    status: ENUM_WORKSPACE_STATUS;
}
