import { ApiKeyCloudTasksProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import {
    Body,
    Controller,
    HttpStatus,
    Post,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequestTimeout } from 'src/common/request/decorators/request.decorator';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import {
    INTEGRATION_DELIVERY_QUEUE,
    INTEGRATION_EVENT_QUEUE,
} from '../constants/integration.constant';
import {
    IntegrationDeliveryTaskHandleDoc,
    IntegrationEventTaskHandleDoc,
} from '../docs/integration.task.doc';
import { IntegrationDeliveryTaskDto } from '../dtos/request/integration-delivery.task.dto';
import { IntegrationEventTaskDto } from '../dtos/request/integration-event.task.dto';
import { IntegrationSendError } from '../errors/integration-send.error';
import { IDestination } from '../interfaces/integration-destination.interface';
import { IntegrationDeliveryService } from '../services/integration-delivery.service';
import { IntegrationDispatchService } from '../services/integration-dispatch.service';

@ApiTags('modules.tasks.integration')
@Controller({ version: '1', path: '/tasks' })
export class IntegrationTaskController {
    constructor(
        private readonly dispatchService: IntegrationDispatchService,
        private readonly deliveryService: IntegrationDeliveryService
    ) {}

    @IntegrationEventTaskHandleDoc()
    @Response('integration.task.processed')
    @ApiKeyCloudTasksProtected()
    @RequestTimeout('60s')
    @Post(`/${INTEGRATION_EVENT_QUEUE}`)
    async handleEvent(
        @Body() { event }: IntegrationEventTaskDto
    ): Promise<IResponse> {
        await this.dispatchService.fanOut(event);

        return {};
    }

    @IntegrationDeliveryTaskHandleDoc()
    @Response('integration.task.processed')
    @ApiKeyCloudTasksProtected()
    @RequestTimeout('60s')
    @Post(`/${INTEGRATION_DELIVERY_QUEUE}`)
    async handleDelivery(
        @Body() { event, destination }: IntegrationDeliveryTaskDto
    ): Promise<IResponse> {
        try {
            await this.deliveryService.deliver(
                event,
                // SAFETY: the DTO requires the id that goes with each kind.
                destination as IDestination
            );
        } catch (err: unknown) {
            if (!(err instanceof IntegrationSendError)) throw err;

            // A receiver that is down is not our bug: a 503 makes Cloud Tasks
            // retry without a Sentry event for every try.
            throw new ServiceUnavailableException({
                statusCode: HttpStatus.SERVICE_UNAVAILABLE,
                message: 'http.serverError.serviceUnavailable',
            });
        }

        return {};
    }
}
