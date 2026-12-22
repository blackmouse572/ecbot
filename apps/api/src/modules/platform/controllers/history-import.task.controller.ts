import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiKeyCloudTasksProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { RequestTimeout } from 'src/common/request/decorators/request.decorator';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { HISTORY_IMPORT_QUEUE } from '../constants/history-import.constant';
import { HistoryImportTaskHandleDoc } from '../docs/history-import.task.doc';
import { HistoryImportTaskDto } from '../dtos/history-import.task.dto';
import { HistoryImportService } from '../services/history-import.service';

/**
 * Advances a channel's old-message import by one chunk. Its own queue keeps a
 * big import from taking dispatch slots from live customer messages on
 * `inbound-event`. `runChunk` is safe to run twice (messages are stored by
 * their platform id, the cursor moves after a conversation is stored).
 */
@ApiTags('modules.tasks.historyImport')
@Controller({ version: '1', path: '/tasks' })
export class HistoryImportTaskController {
    constructor(private readonly historyImport: HistoryImportService) {}

    @HistoryImportTaskHandleDoc()
    @Response('historyImport.task.processed')
    @ApiKeyCloudTasksProtected()
    @RequestTimeout('300s')
    @Post(`/${HISTORY_IMPORT_QUEUE}`)
    async handle(@Body() dto: HistoryImportTaskDto): Promise<IResponse> {
        await this.historyImport.runChunk(dto.historyImportId);
        return {};
    }
}
