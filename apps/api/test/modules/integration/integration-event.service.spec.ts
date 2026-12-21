import { ENUM_WORKSPACE_EVENT } from '@app/modules/integration/enums/workspace-event.enum';
import { IWorkspaceEvent } from '@app/modules/integration/interfaces/workspace-event.interface';
import { IntegrationRepository } from '@app/modules/integration/repository/repositories/integration.repository';
import { IntegrationDispatchService } from '@app/modules/integration/services/integration-dispatch.service';
import { IntegrationEventService } from '@app/modules/integration/services/integration-event.service';
import { NotificationEntity } from '@app/modules/notification/repository/entities/notification.entity';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { MikroORM } from '@mikro-orm/core';
import { Logger } from '@nestjs/common';
import { stub } from './stub.util';

const input: Omit<IWorkspaceEvent, 'id' | 'createdAt'> = {
    type: ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF,
    workspaceId: 'ws-1',
    recipientIds: ['u-1'],
    title: 'A customer needs you',
    message: 'The Agent handed over a conversation.',
    actionUrl: '/shop/conversations/c-1',
    actionText: 'Open',
    data: { conversationId: 'c-1' },
};

function setup() {
    const repository = { existsActive: jest.fn().mockResolvedValue(true) };
    const dispatch = { fanOut: jest.fn().mockResolvedValue(undefined) };

    const cloudTasks = {
        isConfigured: jest.fn().mockReturnValue(true),
        enqueue: jest.fn().mockResolvedValue(undefined),
    };

    const fork = jest.fn(() => ({ name: 'default' }));

    const service = new IntegrationEventService(
        stub<IntegrationRepository>(repository),
        stub<IntegrationDispatchService>(dispatch),
        stub<CloudTasksQueueClient>(cloudTasks),
        stub<MikroORM>({ em: { name: 'default', fork } })
    );

    return { repository, dispatch, cloudTasks, fork, service };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

describe('IntegrationEventService', () => {
    let warn: jest.SpyInstance;
    const unhandled = jest.fn();

    beforeEach(() => {
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
        unhandled.mockClear();
        process.on('unhandledRejection', unhandled);
    });

    afterEach(() => {
        process.off('unhandledRejection', unhandled);
        jest.restoreAllMocks();
    });

    it('queues one task per event', async () => {
        const { service, cloudTasks, dispatch } = setup();

        await service.emit(input);

        expect(cloudTasks.enqueue).toHaveBeenCalledTimes(1);

        const [queue, job, payload, options] = cloudTasks.enqueue.mock
            .calls[0] as [
            string,
            string,
            { event: IWorkspaceEvent },
            { taskName: string },
        ];

        expect(queue).toBe('integration-event');
        expect(job).toBe('fan-out');
        expect(payload.event).toEqual({
            ...input,
            id: expect.stringMatching(/^evt_[0-9a-f-]{36}$/),
            createdAt: expect.any(String),
        });
        expect(new Date(payload.event.createdAt).toISOString()).toBe(
            payload.event.createdAt
        );
        expect(options).toEqual({ taskName: payload.event.id });
        // Cloud Tasks runs the fan-out, not this request.
        expect(dispatch.fanOut).not.toHaveBeenCalled();
    });

    it('does nothing without an active integration', async () => {
        const { service, repository, cloudTasks, dispatch } = setup();
        repository.existsActive.mockResolvedValue(false);

        await service.emit(input);

        expect(repository.existsActive).toHaveBeenCalledWith('ws-1');
        expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        expect(dispatch.fanOut).not.toHaveBeenCalled();
    });

    it('looks for the platform bot when the event is a platform one', async () => {
        const { service, repository } = setup();

        await service.emit({ ...input, workspaceId: null });

        expect(repository.existsActive).toHaveBeenCalledWith(null);
    });

    it('never rejects when the queue is down', async () => {
        const { service, cloudTasks } = setup();
        cloudTasks.enqueue.mockRejectedValue(new Error('queue down'));

        await expect(service.emit(input)).resolves.toBeUndefined();

        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('never rejects when the database is down', async () => {
        const { service, repository } = setup();
        repository.existsActive.mockRejectedValue(new Error('db down'));

        await expect(service.emit(input)).resolves.toBeUndefined();

        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('runs in-process without Cloud Tasks and does not wait', async () => {
        const { service, cloudTasks, dispatch, fork } = setup();
        cloudTasks.isConfigured.mockReturnValue(false);
        dispatch.fanOut.mockReturnValue(new Promise(() => undefined));

        await expect(service.emit(input)).resolves.toBeUndefined();

        expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        expect(dispatch.fanOut).toHaveBeenCalledWith(
            expect.objectContaining({ ...input })
        );
        // Its own EntityManager: the caller's request may end first.
        expect(fork).toHaveBeenCalledTimes(1);
    });

    it('logs an in-process failure instead of leaving it unhandled', async () => {
        const { service, cloudTasks, dispatch } = setup();
        cloudTasks.isConfigured.mockReturnValue(false);
        dispatch.fanOut.mockRejectedValue(new Error('boom'));

        await expect(service.emit(input)).resolves.toBeUndefined();
        await flush();

        expect(warn).toHaveBeenCalledTimes(1);
        expect(unhandled).not.toHaveBeenCalled();
    });

    describe('emitFromNotification', () => {
        const notification = stub<NotificationEntity>({
            title: 'Bell title',
            message: 'Bell message',
            metadata: {
                actionUrl: '/shop/accounts',
                actionText: 'Reconnect',
                data: { conversationId: 'not copied' },
            },
        });

        const base = {
            type: ENUM_WORKSPACE_EVENT.CHANNEL_FAILING,
            workspaceId: 'ws-1',
            recipientIds: ['u-1', 'u-2'],
            data: { accountId: 'a-1' },
        };

        it('takes the text and the link from the bell', async () => {
            const { service, cloudTasks } = setup();

            await service.emitFromNotification({ ...base, notification });

            expect(cloudTasks.enqueue).toHaveBeenCalledWith(
                'integration-event',
                'fan-out',
                {
                    event: {
                        ...base,
                        id: expect.any(String),
                        createdAt: expect.any(String),
                        title: 'Bell title',
                        message: 'Bell message',
                        actionUrl: '/shop/accounts',
                        actionText: 'Reconnect',
                    },
                },
                expect.anything()
            );
        });

        it('does nothing without a notification', async () => {
            const { service, repository, cloudTasks } = setup();

            await service.emitFromNotification(base);

            expect(repository.existsActive).not.toHaveBeenCalled();
            expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        });

        it('sends a bell without a link, and never rejects', async () => {
            const { service, cloudTasks } = setup();
            cloudTasks.enqueue.mockRejectedValue(new Error('queue down'));

            await expect(
                service.emitFromNotification({
                    ...base,
                    notification: stub<NotificationEntity>({
                        title: 'T',
                        message: 'M',
                    }),
                })
            ).resolves.toBeUndefined();

            expect(cloudTasks.enqueue).toHaveBeenCalledTimes(1);
        });
    });
});
