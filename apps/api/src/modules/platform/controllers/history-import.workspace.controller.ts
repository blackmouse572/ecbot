import { IResponse } from '@app/common/response/interfaces/response.interface';
import { AccountHistoryImportResponseDto } from '@app/modules/account/dtos/response/account.history-import.response.dto';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '@app/modules/account/enums/account.status-code.enum';
import { AccountService } from '@app/modules/account/services/account.service';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { AuthJwtAccessProtected } from '@app/modules/auth/decorators/auth.jwt.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import {
    WorkspacePayload,
    WorkspaceScopedProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    Controller,
    NotFoundException,
    Param,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { HistoryImportStartDoc } from '../docs/history-import.workspace.doc';
import { HistoryImportStartRequestDto } from '../dtos/history-import.start.request.dto';
import { HistoryImportService } from '../services/history-import.service';

@ApiTags('modules.workspace.account')
@Controller({
    version: '1',
    path: '/:workspace/account/:accountId/history-import',
})
export class HistoryImportWorkspaceController {
    constructor(
        private readonly accountService: AccountService,
        private readonly historyImportService: HistoryImportService
    ) {}

    @HistoryImportStartDoc()
    @Response('account.startHistoryImport')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.ACCOUNT,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/')
    async start(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('accountId') accountId: string,
        @Body() { days }: HistoryImportStartRequestDto
    ): Promise<IResponse<AccountHistoryImportResponseDto>> {
        // Scoped by workspace so one tenant cannot import into another's channel.
        const account = await this.accountService.findOneByIdOrSlug(
            accountId,
            {},
            workspace.id
        );
        if (!account) {
            throw new NotFoundException({
                statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        const historyImport = await this.historyImportService.start(
            account,
            days
        );
        return {
            data: this.accountService.mapHistoryImport(historyImport)!,
        };
    }
}
