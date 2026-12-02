import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import { AuthJwtAccessProtected } from 'src/modules/auth/decorators/auth.jwt.decorator';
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
import { CustomerTagClassifierAdminRerunDoc } from '../docs/customer-tag-classifier.admin.doc';
import { CustomerTagClassifierRerunRequestDto } from '../dtos/request/customer-tag-classifier.rerun.request.dto';
import { CustomerTagClassifierRerunResponseDto } from '../dtos/response/customer-tag-classifier.rerun.response.dto';
import { CustomerTagClassifierService } from '../services/customer-tag-classifier.service';

/** Lets an admin run the customer classifier again, without a command. */
@ApiTags('modules.admin.customer')
@Controller({
    version: '1',
    path: '/customer/classifier',
})
export class CustomerTagClassifierAdminController {
    constructor(
        private readonly classifierService: CustomerTagClassifierService
    ) {}

    @CustomerTagClassifierAdminRerunDoc()
    @Response('customerTagClassifier.admin.rerun')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.CUSTOMER,
        action: [ENUM_POLICY_ACTION.READ, ENUM_POLICY_ACTION.UPDATE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/rerun')
    async rerun(
        @Body() { since }: CustomerTagClassifierRerunRequestDto
    ): Promise<IResponse<CustomerTagClassifierRerunResponseDto>> {
        const queued = await this.classifierService.rerunSince(since);
        return { data: { queued } };
    }
}
