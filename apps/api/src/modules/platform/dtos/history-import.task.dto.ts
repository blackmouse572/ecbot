import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsEnum, IsUUID } from 'class-validator';
import { ENUM_HISTORY_IMPORT_PROCESS } from '../constants/history-import.constant';

export class HistoryImportTaskDto {
    @ApiProperty({ enum: ENUM_HISTORY_IMPORT_PROCESS, required: true })
    @IsDefined()
    @IsEnum(ENUM_HISTORY_IMPORT_PROCESS)
    jobName: ENUM_HISTORY_IMPORT_PROCESS;

    /** The import to advance by one chunk. */
    @ApiProperty({ type: String, required: true })
    @IsUUID()
    historyImportId: string;
}
