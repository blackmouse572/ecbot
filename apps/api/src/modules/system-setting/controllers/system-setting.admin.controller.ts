import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseEnumPipe,
    Put,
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
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import { ChatbotModelResponseDto } from 'src/modules/chatbot/dtos/response/chatbot.model.response.dto';
import {
    SystemSettingAdminListDoc,
    SystemSettingAdminModelsDoc,
    SystemSettingAdminResetDoc,
    SystemSettingAdminUpdateDoc,
} from '../docs/system-setting.admin.doc';
import { SystemSettingUpdateRequestDto } from '../dtos/request/system-setting.update.request.dto';
import { SystemSettingResponseDto } from '../dtos/response/system-setting.response.dto';
import { ENUM_SYSTEM_SETTING_KEY } from '../enums/system-setting.enum';
import { SystemSettingService } from '../services/system-setting.service';

/**
 * Settings that change how the whole platform runs (AI models, timeouts), so
 * they are super admin only.
 */
@ApiTags('modules.admin.systemSetting')
@Controller({
    version: '1',
    path: '/system-settings',
})
export class SystemSettingAdminController {
    constructor(private readonly systemSettingService: SystemSettingService) {}

    @SystemSettingAdminListDoc()
    @Response('systemSetting.admin.list')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/')
    async list(): Promise<IResponse<SystemSettingResponseDto[]>> {
        return { data: await this.systemSettingService.list() };
    }

    @SystemSettingAdminModelsDoc()
    @Response('systemSetting.admin.models')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.READ],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Get('/:key/models')
    async models(
        @Param('key', new ParseEnumPipe(ENUM_SYSTEM_SETTING_KEY)) key: string
    ): Promise<IResponse<ChatbotModelResponseDto[]>> {
        return {
            data: await this.systemSettingService.models(
                // SAFETY: ParseEnumPipe above only lets enum values through.
                key as ENUM_SYSTEM_SETTING_KEY
            ),
        };
    }

    @SystemSettingAdminUpdateDoc()
    @Response('systemSetting.admin.update')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Put('/:key')
    async update(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        // Annotated `string`, not the enum: an enum-typed param fails the
        // global ValidationPipe (see maintenance.admin.controller.ts).
        @Param('key', new ParseEnumPipe(ENUM_SYSTEM_SETTING_KEY)) key: string,
        @Body() { value }: SystemSettingUpdateRequestDto
    ): Promise<IResponse<SystemSettingResponseDto>> {
        return {
            data: await this.systemSettingService.update(
                // SAFETY: ParseEnumPipe above only lets enum values through.
                key as ENUM_SYSTEM_SETTING_KEY,
                value,
                user
            ),
        };
    }

    @SystemSettingAdminResetDoc()
    @Response('systemSetting.admin.reset')
    @PolicyAbilityProtected({
        subject: ENUM_POLICY_SUBJECT.UTILITIES,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })
    @PolicyRoleProtected(ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN)
    @UserProtected()
    @AuthJwtAccessProtected()
    @ApiKeyProtected()
    @Delete('/:key')
    async reset(
        @AuthJwtPayload('user', UserParsePipe) user: UserEntity,
        @Param('key', new ParseEnumPipe(ENUM_SYSTEM_SETTING_KEY)) key: string
    ): Promise<IResponse<SystemSettingResponseDto>> {
        return {
            data: await this.systemSettingService.reset(
                // SAFETY: ParseEnumPipe above only lets enum values through.
                key as ENUM_SYSTEM_SETTING_KEY,
                user
            ),
        };
    }
}
