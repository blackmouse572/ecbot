import { PaginationQuery } from '@app/common/pagination/decorators/pagination.decorator';
import { PaginationListDto } from '@app/common/pagination/dtos/pagination.list.dto';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from '@app/common/pagination/enums/pagination.enum';
import { PaginationService } from '@app/common/pagination/services/pagination.service';
import {
    Response,
    ResponsePaging,
} from '@app/common/response/decorators/response.decorator';
import {
    IResponse,
    IResponsePaging,
} from '@app/common/response/interfaces/response.interface';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import {
    PolicyAbilityProtected,
    PolicyRoleProtected,
} from '@app/modules/policy/decorators/policy.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { RequestTimeout } from '@app/common/request/decorators/request.decorator';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { UserParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseEnumPipe,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MAINTENANCE_RUN_TIMEOUT } from '../constants/maintenance.constant';
import {
    MaintenanceAdminListDoc,
    MaintenanceAdminRunDoc,
    MaintenanceAdminRunsDoc,
} from '../docs/maintenance.admin.doc';
import { MaintenanceRunRequestDto } from '../dtos/request/maintenance.run.request.dto';
import { MaintenanceRunResponseDto } from '../dtos/response/maintenance.run.response.dto';
import { MaintenanceScriptListResponseDto } from '../dtos/response/maintenance.script-list.response.dto';
import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';
import { MaintenanceService } from '../services/maintenance.service';

/**
 * One-off data scripts a super admin runs by hand, since deploys run no CLI.
 * Each touches every workspace, so they are super admin only.
 */
@ApiTags('modules.admin.maintenance')
@Controller({
    version: '1',
    path: '/maintenance/scripts',
})
export class MaintenanceAdminController {
    constructor(
        private readonly maintenanceService: MaintenanceService,
        private readonly paginationService: PaginationService
    ) {}

    @MaintenanceAdminListDoc()
    @Response('maintenance.admin.list')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(): Promise<IResponse<MaintenanceScriptListResponseDto[]>> {
        return { data: await this.maintenanceService.list() };
    }

    @MaintenanceAdminRunsDoc()
    @ResponsePaging('maintenance.admin.runs')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:script/runs')
    async runs(
        // `string` for the same reason as in run() below.
        @Param('script', new ParseEnumPipe(ENUM_MAINTENANCE_SCRIPT))
        script: string,
        @PaginationQuery({
            defaultOrderBy: 'createdAt',
            defaultOrderDirection: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
        })
        { _limit, _offset, _order }: PaginationListDto
    ): Promise<IResponsePaging<MaintenanceRunResponseDto>> {
        const { runs, total } = await this.maintenanceService.listRuns(
            // SAFETY: ParseEnumPipe above only lets enum values through.
            script as ENUM_MAINTENANCE_SCRIPT,
            { paging: { limit: _limit, offset: _offset }, order: _order }
        );

        return {
            _pagination: {
                total,
                totalPage: this.paginationService.totalPage(total, _limit),
            },
            data: runs,
        };
    }

    @MaintenanceAdminRunDoc()
    @Response('maintenance.admin.run')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    // Scripts walk every workspace: the global 30s cap would answer 408
    // while the run carries on and holds the lock.
    @RequestTimeout(MAINTENANCE_RUN_TIMEOUT)
    @HttpCode(HttpStatus.OK)
    @Post('/:script/run')
    async run(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        // Annotated `string`, not the enum: `design:paramtypes` emits the enum
        // object for an enum-typed param, and the global ValidationPipe
        // (forbidUnknownValues) rejects every request. ParseEnumPipe checks it.
        @Param('script', new ParseEnumPipe(ENUM_MAINTENANCE_SCRIPT))
        script: string,
        @Body() { dryRun }: MaintenanceRunRequestDto
    ): Promise<IResponse<MaintenanceRunResponseDto>> {
        return {
            data: await this.maintenanceService.run(
                // SAFETY: ParseEnumPipe above only lets enum values through.
                script as ENUM_MAINTENANCE_SCRIPT,
                dryRun ?? false,
                user
            ),
        };
    }
}
