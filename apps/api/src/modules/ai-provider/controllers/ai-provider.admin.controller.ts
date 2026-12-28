import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseEnumPipe,
    ParseUUIDPipe,
    Patch,
    Post,
} from '@nestjs/common';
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
import { ENUM_SYSTEM_SETTING_KEY } from 'src/modules/system-setting/enums/system-setting.enum';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import {
    AiProviderAdminCreateDoc,
    AiProviderAdminDeleteDoc,
    AiProviderAdminFeaturesDoc,
    AiProviderAdminListDoc,
    AiProviderAdminModelsDoc,
    AiProviderAdminTestDoc,
    AiProviderAdminUpdateDoc,
} from '../docs/ai-provider.admin.doc';
import { AiProviderCreateRequestDto } from '../dtos/request/ai-provider.create.request.dto';
import { AiProviderUpdateRequestDto } from '../dtos/request/ai-provider.update.request.dto';
import { AiProviderFeatureListResponseDto } from '../dtos/response/ai-provider.feature-list.response.dto';
import { AiProviderListResponseDto } from '../dtos/response/ai-provider.list.response.dto';
import { AiProviderModelGroupListResponseDto } from '../dtos/response/ai-provider.model-group-list.response.dto';
import { AiProviderResponseDto } from '../dtos/response/ai-provider.response.dto';
import { AiProviderSavedResponseDto } from '../dtos/response/ai-provider.saved.response.dto';
import { AiProviderTestResponseDto } from '../dtos/response/ai-provider-test.response.dto';
import { AiProviderFeatureService } from '../services/ai-provider-feature.service';
import { AiProviderService } from '../services/ai-provider.service';

/** The AI providers of the whole instance: super admin only. */
@ApiTags('modules.admin.aiProvider')
@Controller({
    version: '1',
    path: '/ai-providers',
})
export class AiProviderAdminController {
    constructor(
        private readonly aiProviderService: AiProviderService,
        private readonly aiProviderFeatureService: AiProviderFeatureService
    ) {}

    @AiProviderAdminListDoc()
    @Response('aiProvider.admin.list')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(): Promise<IResponse<AiProviderListResponseDto>> {
        return { data: await this.aiProviderService.list() };
    }

    @AiProviderAdminFeaturesDoc()
    @Response('aiProvider.admin.features')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/features')
    async features(): Promise<IResponse<AiProviderFeatureListResponseDto>> {
        return {
            data: { features: await this.aiProviderFeatureService.list() },
        };
    }

    @AiProviderAdminModelsDoc()
    @Response('aiProvider.admin.models')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/models/:key')
    async models(
        // Annotated `string`, not the enum: an enum-typed param fails the
        // global ValidationPipe (see system-setting.admin.controller.ts).
        @Param('key', new ParseEnumPipe(ENUM_SYSTEM_SETTING_KEY)) key: string
    ): Promise<IResponse<AiProviderModelGroupListResponseDto>> {
        return {
            data: await this.aiProviderService.models(
                // SAFETY: ParseEnumPipe above only lets enum values through.
                key as ENUM_SYSTEM_SETTING_KEY
            ),
        };
    }

    @AiProviderAdminTestDoc()
    @Response('aiProvider.admin.test')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @HttpCode(HttpStatus.OK)
    @Post('/test')
    async test(
        @Body() body: AiProviderCreateRequestDto
    ): Promise<IResponse<AiProviderTestResponseDto>> {
        return { data: await this.aiProviderService.test(body) };
    }

    @AiProviderAdminCreateDoc()
    @Response('aiProvider.admin.create')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Post('/')
    async create(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Body() body: AiProviderCreateRequestDto
    ): Promise<IResponse<AiProviderSavedResponseDto>> {
        return { data: await this.aiProviderService.create(body, user) };
    }

    @AiProviderAdminUpdateDoc()
    @Response('aiProvider.admin.update')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Patch('/:aiProvider')
    async update(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Param('aiProvider', ParseUUIDPipe) id: string,
        @Body() body: AiProviderUpdateRequestDto
    ): Promise<IResponse<AiProviderResponseDto>> {
        return { data: await this.aiProviderService.update(id, body, user) };
    }

    @AiProviderAdminDeleteDoc()
    @Response('aiProvider.admin.delete')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/:aiProvider')
    async remove(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Param('aiProvider', ParseUUIDPipe) id: string
    ): Promise<void> {
        await this.aiProviderService.remove(id, user);
    }
}
