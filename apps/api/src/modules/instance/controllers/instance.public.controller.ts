import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RequestEmailPipe } from 'src/common/request/pipes/request.email.pipe';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { ApiKeyProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import {
    InstancePublicGetDoc,
    InstancePublicSetupDoc,
} from '../docs/instance.public.doc';
import { InstanceSetupRequestDto } from '../dtos/request/instance.setup.request.dto';
import { InstanceResponseDto } from '../dtos/response/instance.response.dto';
import { InstanceService } from '../services/instance.service';
import { InstanceSetupService } from '../services/instance.setup.service';

@ApiTags('modules.public.instance')
@Controller({
    version: '1',
    path: '/instance',
})
export class InstancePublicController {
    constructor(
        private readonly instanceService: InstanceService,
        private readonly instanceSetupService: InstanceSetupService
    ) {}

    @InstancePublicGetDoc()
    @Response('instance.get')
    @ApiKeyProtected()
    @Get('/')
    async get(): Promise<IResponse<InstanceResponseDto>> {
        return { data: await this.instanceService.get() };
    }

    /** The app signs in with the same email and password right after. */
    @InstancePublicSetupDoc()
    @Response('instance.setup')
    @ApiKeyProtected()
    @Throttle({ default: { ttl: 60000, limit: 10 } })
    @HttpCode(HttpStatus.CREATED)
    @Post('/setup')
    async setup(
        @Body(new RequestEmailPipe()) dto: InstanceSetupRequestDto
    ): Promise<IResponse<void>> {
        await this.instanceSetupService.setup(dto);

        return {};
    }
}
