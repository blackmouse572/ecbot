import { IResponse } from '@app/common/response/interfaces/response.interface';
import { ANALYTICS_RANGE_DAYS } from '@app/modules/analytics/constants/analytics.constant';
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
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import {
    CustomerArrivalConversationListDoc,
    CustomerArrivalCustomerListDoc,
    CustomerArrivalReportDoc,
} from '../docs/customer-arrival.workspace.doc';
import { CustomerArrivalReportRequestDto } from '../dtos/request/customer-arrival.report.request.dto';
import { CustomerArrivalGetResponseDto } from '../dtos/response/customer-arrival.get.response.dto';
import { CustomerArrivalReportResponseDto } from '../dtos/response/customer-arrival.report.response.dto';
import { CustomerArrivalService } from '../services/customer-arrival.service';

/** "Khách đến từ": where customers came from, read off each chat. */
@ApiTags('modules.workspace.customer')
@Controller({ version: '1', path: '/:workspace/customer-arrivals' })
export class CustomerArrivalWorkspaceController {
    constructor(private readonly arrivalService: CustomerArrivalService) {}

    @CustomerArrivalReportDoc()
    @Response('customer.arrival.report')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/report')
    async report(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Query() { range }: CustomerArrivalReportRequestDto
    ): Promise<IResponse<CustomerArrivalReportResponseDto>> {
        return {
            data: await this.arrivalService.report(
                workspace.id,
                ANALYTICS_RANGE_DAYS[range]
            ),
        };
    }

    @CustomerArrivalCustomerListDoc()
    @Response('customer.arrival.list')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/customers/:id')
    async listForCustomer(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string
    ): Promise<IResponse<CustomerArrivalGetResponseDto[]>> {
        return {
            data: await this.arrivalService.listForCustomer(workspace.id, id),
        };
    }

    @CustomerArrivalConversationListDoc()
    @Response('customer.arrival.list')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/conversations/:id')
    async listForConversation(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string
    ): Promise<IResponse<CustomerArrivalGetResponseDto[]>> {
        return {
            data: await this.arrivalService.listForConversation(
                workspace.id,
                id
            ),
        };
    }
}
