import { applyDecorators } from '@nestjs/common';
import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from 'src/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from 'src/common/doc/enums/doc.enum';
import { HistoryImportTaskDto } from '../dtos/history-import.task.dto';

export function HistoryImportTaskHandleDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                "Run one chunk of a channel's old-message import (Cloud Tasks callback)",
            description:
                'Internal back-channel: Cloud Tasks POSTs here from the history-import queue, which HistoryImportService feeds one task per chunk of conversations. Not called by any client app.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: HistoryImportTaskDto,
        }),
        DocAuth({ xApiKey: true }),
        DocResponse('historyImport.task.processed')
    );
}
