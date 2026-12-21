import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { IntegrationDeliveryTaskDto } from '../dtos/request/integration-delivery.task.dto';
import { IntegrationEventTaskDto } from '../dtos/request/integration-event.task.dto';

export function IntegrationEventTaskHandleDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Queue one delivery per destination of an event (Cloud Tasks callback)',
            description:
                'Internal back-channel: Cloud Tasks POSTs here for every workspace event. Not called by any client app.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: IntegrationEventTaskDto,
        }),
        DocAuth({ xApiKey: true }),
        DocResponse('integration.task.processed')
    );
}

export function IntegrationDeliveryTaskHandleDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Send one event to one chat or webhook (Cloud Tasks callback)',
            description:
                'Internal back-channel: Cloud Tasks POSTs here for every destination, and again after a 503. Not called by any client app.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: IntegrationDeliveryTaskDto,
        }),
        DocAuth({ xApiKey: true }),
        DocResponse('integration.task.processed')
    );
}
