import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { MaintenanceDocParamsScript } from '../constants/maintenance.doc.constant';
import { MaintenanceRunRequestDto } from '../dtos/request/maintenance.run.request.dto';
import { MaintenanceRunResponseDto } from '../dtos/response/maintenance.run.response.dto';
import { MaintenanceScriptListResponseDto } from '../dtos/response/maintenance.script-list.response.dto';

export function MaintenanceAdminListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'list the data scripts with the last run of each' }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<MaintenanceScriptListResponseDto>(
            'maintenance.admin.list',
            { dto: MaintenanceScriptListResponseDto, isArray: true }
        )
    );
}

export function MaintenanceAdminRunDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'run one data script now and return its counts' }),
        DocRequest({
            params: [...MaintenanceDocParamsScript],
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: MaintenanceRunRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponse<MaintenanceRunResponseDto>('maintenance.admin.run', {
            dto: MaintenanceRunResponseDto,
        })
    );
}

export function MaintenanceAdminRunsDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: "list one script's runs, newest first" }),
        DocRequest({ params: [...MaintenanceDocParamsScript] }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ role: true, policy: true }),
        DocResponsePaging<MaintenanceRunResponseDto>('maintenance.admin.runs', {
            dto: MaintenanceRunResponseDto,
        })
    );
}
