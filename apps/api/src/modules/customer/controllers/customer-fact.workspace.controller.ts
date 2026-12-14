import { IResponse } from '@app/common/response/interfaces/response.interface';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { ApiKeyProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from '@app/modules/auth/decorators/auth.jwt.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { UserProtected } from '@app/modules/user/decorators/user.decorator';
import { UserParsePipe } from '@app/modules/user/pipes/user.parse.pipe';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import {
    WorkspacePayload,
    WorkspaceScopedProtected,
} from '@app/modules/workspace/decorators/workspace.decorator';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import {
    CustomerFactWorkspaceCreateDoc,
    CustomerFactWorkspaceDeleteDoc,
    CustomerFactWorkspaceListDoc,
    CustomerFactWorkspaceUpdateDoc,
} from '../docs/customer-fact.workspace.doc';
import { CustomerFactCreateRequestDto } from '../dtos/request/customer-fact.create.request.dto';
import { CustomerFactUpdateRequestDto } from '../dtos/request/customer-fact.update.request.dto';
import { CustomerFactGetResponseDto } from '../dtos/response/customer-fact.get.response.dto';
import { CustomerFactService } from '../services/customer-fact.service';

/** "Ghi nhớ": what the shop remembers about a customer. */
@ApiTags('modules.workspace.customer')
@Controller({ version: '1', path: '/:workspace/customers/:id/facts' })
export class CustomerFactWorkspaceController {
    constructor(
        private readonly factService: CustomerFactService,
        private readonly activityService: ActivityService
    ) {}

    @CustomerFactWorkspaceListDoc()
    @Response('customer.fact.list')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string
    ): Promise<IResponse<CustomerFactGetResponseDto[]>> {
        return { data: await this.factService.list(id, workspace.id) };
    }

    @CustomerFactWorkspaceCreateDoc()
    @Response('customer.fact.create')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/')
    async create(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: CustomerFactCreateRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<CustomerFactGetResponseDto>> {
        const fact = await this.factService.create(
            id,
            workspace.id,
            dto,
            user.id
        );
        await this.log(user, workspace, id, fact.id);
        return { data: fact };
    }

    @CustomerFactWorkspaceUpdateDoc()
    @Response('customer.fact.update')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/:factId')
    async update(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string,
        @Param('factId', ParseUUIDPipe) factId: string,
        @Body() dto: CustomerFactUpdateRequestDto,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<IResponse<CustomerFactGetResponseDto>> {
        const fact = await this.factService.update(
            id,
            workspace.id,
            factId,
            dto,
            user.id
        );
        await this.log(user, workspace, id, factId);
        return { data: fact };
    }

    @CustomerFactWorkspaceDeleteDoc()
    @Response('customer.fact.delete')
    @WorkspaceScopedProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete('/:factId')
    async remove(
        @WorkspacePayload() workspace: WorkspaceEntity,
        @Param('id', ParseUUIDPipe) id: string,
        @Param('factId', ParseUUIDPipe) factId: string,
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity
    ): Promise<void> {
        await this.factService.delete(id, workspace.id, factId, user.id);
        await this.log(user, workspace, id, factId);
    }

    private log(
        user: UserEntity,
        workspace: WorkspaceEntity,
        customerId: string,
        factId: string
    ) {
        return this.activityService.createByUserWithWorkspace(user, workspace, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.CUSTOMER,
            metadata: { id: customerId, factId },
        });
    }
}
