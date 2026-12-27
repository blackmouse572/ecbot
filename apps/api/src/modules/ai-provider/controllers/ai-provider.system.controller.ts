import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { ApiKeySystemProtected } from 'src/modules/api-key/decorators/api-key.decorator';
import { AiProviderSystemListDoc } from '../docs/ai-provider.system.doc';
import { AiProviderInternalResponseDto } from '../dtos/response/ai-provider.internal.response.dto';
import { AiProviderService } from '../services/ai-provider.service';

/** The AI service fetches provider keys here, so only the API ever holds SECRET_KEY. */
@ApiTags('modules.system.aiProvider')
@Controller({
    version: '1',
    path: '/internal/ai-providers',
})
export class AiProviderSystemController {
    constructor(private readonly aiProviderService: AiProviderService) {}

    @AiProviderSystemListDoc()
    @Response('aiProvider.system.list')
    @ApiKeySystemProtected()
    @Get('/')
    async list(): Promise<IResponse<AiProviderInternalResponseDto[]>> {
        return { data: await this.aiProviderService.internalList() };
    }
}
