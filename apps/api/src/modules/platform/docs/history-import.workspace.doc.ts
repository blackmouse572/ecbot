import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { AccountDocParamsId } from '@app/modules/account/constants/account.doc.constant';
import { AccountHistoryImportResponseDto } from '@app/modules/account/dtos/response/account.history-import.response.dto';
import { applyDecorators } from '@nestjs/common';
import { HistoryImportStartRequestDto } from '../dtos/history-import.start.request.dto';

export function HistoryImportStartDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                "Import a channel's old messages, stored as history and never answered. Starts once the channel has an agent.",
        }),
        DocRequest({
            params: AccountDocParamsId,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: HistoryImportStartRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocResponse<AccountHistoryImportResponseDto>(
            'account.startHistoryImport',
            { dto: AccountHistoryImportResponseDto }
        )
    );
}
