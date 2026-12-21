import 'reflect-metadata';
import {
    REQUEST_CUSTOM_TIMEOUT_META_KEY,
    REQUEST_CUSTOM_TIMEOUT_VALUE_META_KEY,
} from '@app/common/request/constants/request.constant';
import { RequestValidationPipe } from '@app/common/request/pipes/request.validation.pipe';
import { IntegrationTaskController } from '@app/modules/integration/controllers/integration.task.controller';
import { IntegrationDeliveryTaskDto } from '@app/modules/integration/dtos/request/integration-delivery.task.dto';
import { IntegrationEventTaskDto } from '@app/modules/integration/dtos/request/integration-event.task.dto';
import { IntegrationSendError } from '@app/modules/integration/errors/integration-send.error';
import { IntegrationDeliveryService } from '@app/modules/integration/services/integration-delivery.service';
import { IntegrationDispatchService } from '@app/modules/integration/services/integration-dispatch.service';
import { Type, ValidationPipe } from '@nestjs/common';
import { stub } from './stub.util';

const ID = '7c1e2b4a-1d2f-4c3b-9a8e-0f1e2d3c4b5a';

const event = {
    id: `evt_${ID}`,
    type: 'conversation.handoff',
    workspaceId: ID,
    recipientIds: [ID],
    title: 'T',
    message: 'M',
    actionUrl: '/shop/conversations/c-1',
    actionText: 'Open',
    data: { conversationId: ID, reason: 'keyword_trigger' },
    createdAt: '2026-12-21T10:00:00.000Z',
};

const eventTask = (overrides: object = {}) => ({
    jobName: 'fan-out',
    event: { ...event, ...overrides },
});

const deliveryTask = (destination: object) => ({
    jobName: 'deliver',
    event,
    destination,
});

/** The body as Cloud Tasks posts it: undefined fields are gone. */
const overHttp = (body: object): unknown => JSON.parse(JSON.stringify(body));

describe('IntegrationTaskController', () => {
    const dispatch = { fanOut: jest.fn() };
    const delivery = { deliver: jest.fn() };

    const controller = new IntegrationTaskController(
        stub<IntegrationDispatchService>(dispatch),
        stub<IntegrationDeliveryService>(delivery)
    );

    beforeEach(() => jest.resetAllMocks());

    // The plain pipe from the plan, and the stricter one the app runs.
    describe.each([
        [
            'ValidationPipe',
            new ValidationPipe({ transform: true, forbidUnknownValues: true }),
        ],
        ['RequestValidationPipe', new RequestValidationPipe()],
    ])('bodies through %s', (_, pipe) => {
        const parse = <T>(metatype: Type<T>, body: object): Promise<T> =>
            pipe.transform(overHttp(body), { type: 'body', metatype });

        it('accepts a fan-out task as emit queues it', async () => {
            const dto = await parse(IntegrationEventTaskDto, eventTask());

            await controller.handleEvent(dto);

            expect(dispatch.fanOut).toHaveBeenCalledTimes(1);
            expect(
                overHttp((dispatch.fanOut.mock.calls[0] as [object])[0])
            ).toEqual(event);
        });

        it('accepts a platform event, without a workspace or a link', async () => {
            await expect(
                parse(
                    IntegrationEventTaskDto,
                    eventTask({
                        type: 'platform.waitlist_joined',
                        workspaceId: null,
                        recipientIds: [],
                        actionUrl: undefined,
                        actionText: undefined,
                        data: {},
                    })
                )
            ).resolves.toMatchObject({ event: { workspaceId: null } });
        });

        it.each([
            { kind: 'CHAT', linkId: ID },
            { kind: 'WEBHOOK', integrationId: ID },
        ])('accepts a delivery task to %p', async destination => {
            const dto = await parse(
                IntegrationDeliveryTaskDto,
                deliveryTask(destination)
            );

            await controller.handleDelivery(dto);

            const [sent, to] = delivery.deliver.mock.calls[0] as object[];
            expect(overHttp(sent)).toEqual(event);
            expect(overHttp(to)).toEqual(destination);
        });

        it.each([
            { type: 'not.an.event' },
            { workspaceId: undefined },
            { workspaceId: 'ws' },
            { recipientIds: 'u-1' },
            { title: undefined },
            { data: 'text' },
        ])('rejects an event with %p', async overrides => {
            await expect(
                parse(IntegrationEventTaskDto, eventTask(overrides))
            ).rejects.toBeDefined();
        });

        it('rejects a task without an event', async () => {
            await expect(
                parse(IntegrationEventTaskDto, { jobName: 'fan-out' })
            ).rejects.toBeDefined();
        });

        it.each([
            { kind: 'CHAT' },
            { kind: 'CHAT', integrationId: ID },
            { kind: 'WEBHOOK', linkId: ID },
            { kind: 'EMAIL', linkId: ID },
            {},
        ])('rejects a delivery to %p', async destination => {
            await expect(
                parse(IntegrationDeliveryTaskDto, deliveryTask(destination))
            ).rejects.toBeDefined();
        });
    });

    it('answers 503 on RETRY so Cloud Tasks tries again', async () => {
        delivery.deliver.mockRejectedValue(
            new IntegrationSendError('RETRY', 'HTTP 500')
        );

        await expect(
            controller.handleDelivery(
                stub<IntegrationDeliveryTaskDto>(
                    deliveryTask({ kind: 'CHAT', linkId: ID })
                )
            )
        ).rejects.toMatchObject({ status: 503 });
    });

    it('lets any other failure through as it is', async () => {
        const failure = new Error('db down');
        delivery.deliver.mockRejectedValue(failure);

        await expect(
            controller.handleDelivery(
                stub<IntegrationDeliveryTaskDto>(
                    deliveryTask({ kind: 'CHAT', linkId: ID })
                )
            )
        ).rejects.toBe(failure);
    });

    it.each(['handleEvent', 'handleDelivery'] as const)(
        '%s has more time than a 10 second send',
        method => {
            const handler = IntegrationTaskController.prototype[method];

            expect(
                Reflect.getMetadata(REQUEST_CUSTOM_TIMEOUT_META_KEY, handler)
            ).toBe(true);
            expect(
                Reflect.getMetadata(
                    REQUEST_CUSTOM_TIMEOUT_VALUE_META_KEY,
                    handler
                )
            ).toBe('60s');
        }
    );
});
