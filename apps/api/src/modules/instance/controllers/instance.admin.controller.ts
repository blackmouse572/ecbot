import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    AuthJwtAccessProtected,
    AuthJwtPayload,
} from 'src/modules/auth/decorators/auth.jwt.decorator';
import {
    PolicyAbilityProtected,
    PolicyRoleProtected,
} from 'src/modules/policy/decorators/policy.decorator';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { UserProtected } from 'src/modules/user/decorators/user.decorator';
import { UserParsePipe } from 'src/modules/user/pipes/user.parse.pipe';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import {
    InstanceAdminGetDoc,
    InstanceAdminUpdateSignUpDoc,
} from '../docs/instance.admin.doc';
import { InstanceSignUpRequestDto } from '../dtos/request/instance.sign-up.request.dto';
import { InstanceAdminResponseDto } from '../dtos/response/instance.admin.response.dto';
import { InstanceService } from '../services/instance.service';

/** Settings › Máy chủ này: who can create an account on this server. */
@ApiTags('modules.admin.instance')
@Controller({
    version: '1',
    path: '/instance',
})
export class InstanceAdminController {
    constructor(private readonly instanceService: InstanceService) {}

    @InstanceAdminGetDoc()
    @Response('instance.admin.get')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async get(): Promise<IResponse<InstanceAdminResponseDto>> {
        return { data: await this.instanceService.getAdmin() };
    }

    @InstanceAdminUpdateSignUpDoc()
    @Response('instance.admin.updateSignUp')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/sign-up')
    async updateSignUp(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Body() { open }: InstanceSignUpRequestDto
    ): Promise<IResponse<InstanceAdminResponseDto>> {
        return { data: await this.instanceService.updateSignUp(open, user) };
    }
}
