import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt } from 'class-validator';
import { HISTORY_IMPORT_DAY_OPTIONS } from '../constants/history-import.constant';

export class HistoryImportStartRequestDto {
    @ApiProperty({
        description: 'How far back to import, in days',
        enum: HISTORY_IMPORT_DAY_OPTIONS,
        example: 90,
    })
    @IsInt()
    @IsIn([...HISTORY_IMPORT_DAY_OPTIONS])
    days: number;
}
