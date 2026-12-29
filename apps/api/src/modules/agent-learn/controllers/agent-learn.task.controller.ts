import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiKeyCloudTasksProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { RequestTimeout } from 'src/common/request/decorators/request.decorator';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { AGENT_LEARN_QUEUE } from '../constants/agent-learn.constant';
import { AgentLearnTaskHandleDoc } from '../docs/agent-learn.task.doc';
import { AgentLearnTaskRequestDto } from '../dtos/request/agent-learn.task.request.dto';
import { AgentLearnService } from '../services/agent-learn.service';

/**
 * Runs one agent learn job. Its own queue keeps a slow learn (channel reads
 * plus several model calls) off `inbound-event`. `run` is safe to run twice:
 * it only starts a queued run, or one whose worker died.
 */
@ApiTags('modules.tasks.agentLearn')
@Controller({ version: '1', path: '/tasks' })
export class AgentLearnTaskController {
    constructor(private readonly agentLearnService: AgentLearnService) {}

    @AgentLearnTaskHandleDoc()
    @Response('agentBuilder.learn.task.processed')
    @ApiKeyCloudTasksProtected()
    @RequestTimeout('300s')
    @Post(`/${AGENT_LEARN_QUEUE}`)
    async handle(@Body() dto: AgentLearnTaskRequestDto): Promise<IResponse> {
        await this.agentLearnService.run(dto.learnRunId);
        return {};
    }
}
