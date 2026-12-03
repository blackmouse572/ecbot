import { ENUM_MARKETING_POST_PROCESS } from '../enums/marketing-post.enum';
import { MarketingPostSuggestService } from '../services/marketing-post-suggest.service';
import { ApiKeyCloudTasksProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequestTimeout } from 'src/common/request/decorators/request.decorator';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { MARKETING_POST_QUEUE } from '../constants/marketing-post.constant';
import { MarketingPostTaskHandleDoc } from '../docs/marketing-post.task.doc';
import { MarketingPostTaskDto } from '../dtos/marketing-post.task.dto';
import { MarketingPostPublishService } from '../services/marketing-post-publish.service';

@ApiTags('modules.tasks.marketing-post')
@Controller({ version: '1', path: '/tasks' })
export class MarketingPostTaskController {
    constructor(
        private readonly publishService: MarketingPostPublishService,
        private readonly suggestService: MarketingPostSuggestService
    ) {}

    @MarketingPostTaskHandleDoc()
    @Response('marketingPost.task.processed')
    @ApiKeyCloudTasksProtected()
    @RequestTimeout('120s')
    @Post(`/${MARKETING_POST_QUEUE}`)
    async handle(@Body() dto: MarketingPostTaskDto): Promise<IResponse> {
        if (dto.jobName === ENUM_MARKETING_POST_PROCESS.SUGGEST) {
            await this.suggestService.suggest(dto.workspaceId);
        } else {
            await this.publishService.publish(dto.postId);
        }
        return {};
    }
}
