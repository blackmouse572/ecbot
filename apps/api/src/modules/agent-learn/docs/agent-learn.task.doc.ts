import { applyDecorators } from '@nestjs/common';
import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from 'src/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from 'src/common/doc/enums/doc.enum';
import { AgentLearnTaskRequestDto } from '../dtos/request/agent-learn.task.request.dto';

export function AgentLearnTaskHandleDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Run one agent learn job: read channels, ask the AI, save the draft (Cloud Tasks callback)',
            description:
                'Internal back-channel: Cloud Tasks POSTs here from the agent-learn queue, one task per run. Not called by any client app.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: AgentLearnTaskRequestDto,
        }),
        DocAuth({ xApiKey: true }),
        DocResponse('agentBuilder.learn.task.processed')
    );
}
