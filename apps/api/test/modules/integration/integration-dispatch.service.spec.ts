import { ENUM_INTEGRATION_PROVIDER } from '@app/modules/integration/enums/integration.enum';
import { ENUM_WORKSPACE_EVENT } from '@app/modules/integration/enums/workspace-event.enum';
import { IWorkspaceEvent } from '@app/modules/integration/interfaces/workspace-event.interface';
import { IntegrationChatLinkRepository } from '@app/modules/integration/repository/repositories/integration-chat-link.repository';
import { IntegrationRepository } from '@app/modules/integration/repository/repositories/integration.repository';
import { IntegrationDeliveryService } from '@app/modules/integration/services/integration-delivery.service';
import { IntegrationDispatchService } from '@app/modules/integration/services/integration-dispatch.service';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { MikroORM } from '@mikro-orm/core';
import { Logger } from '@nestjs/common';
import { stub } from './stub.util';

const HANDOFF = ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF;

const event: IWorkspaceEvent = {
    id: 'evt_1',
    type: HANDOFF,
    workspaceId: 'ws-1',
    recipientIds: ['u1', 'u2', 'u3'],
    title: 'T',
    message: 'M',
    data: {},
    createdAt: '2026-12-21T10:00:00.000Z',
};

const bot = {
    id: 'bot',
    provider: ENUM_INTEGRATION_PROVIDER.TELEGRAM,
    config: {},
};

const webhook = (id: string, events: string[]) => ({
    id,
    provider: ENUM_INTEGRATION_PROVIDER.WEBHOOK,
    config: { url: 'https://shop.example/hook', events },
});

const link = (id: string, userId: string, mutedEvents: string[] = []) => ({
    id,
    user: { id: userId },
    mutedEvents,
});

function setup() {
    const integrations = { findActive: jest.fn().mockResolvedValue([]) };
    const links = { findActiveByIntegrations: jest.fn().mockResolvedValue([]) };
    const delivery = { deliver: jest.fn().mockResolvedValue(undefined) };

    const cloudTasks = {
        isConfigured: jest.fn().mockReturnValue(true),
        enqueue: jest.fn().mockResolvedValue(undefined),
    };

    const fork = jest.fn(() => ({ name: 'default' }));

    const service = new IntegrationDispatchService(
        stub<IntegrationRepository>(integrations),
        stub<IntegrationChatLinkRepository>(links),
        stub<IntegrationDeliveryService>(delivery),
        stub<CloudTasksQueueClient>(cloudTasks),
        stub<MikroORM>({ em: { name: 'default', fork } })
    );

    const queued = () =>
        cloudTasks.enqueue.mock.calls.map(
            ([, , payload]) => (payload as { destination: unknown }).destination
        );

    return { integrations, links, delivery, cloudTasks, fork, service, queued };
}

describe('IntegrationDispatchService', () => {
    let warn: jest.SpyInstance;

    beforeEach(() => {
        warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    });

    afterEach(() => jest.restoreAllMocks());

    it('sends to linked recipients and subscribed webhooks only', async () => {
        const { service, integrations, links, queued } = setup();
        integrations.findActive.mockResolvedValue([
            bot,
            webhook('hook-a', [HANDOFF]),
            webhook('hook-b', [ENUM_WORKSPACE_EVENT.TOKENS_LOW]),
        ]);
        links.findActiveByIntegrations.mockResolvedValue([
            link('l1', 'u1'),
            link('l2', 'u2', [HANDOFF]),
            link('l4', 'u4'),
        ]);

        await service.fanOut(event);

        expect(integrations.findActive).toHaveBeenCalledWith('ws-1');
        expect(queued()).toHaveLength(2);
        expect(queued()).toEqual(
            expect.arrayContaining([
                { kind: 'CHAT', linkId: 'l1' },
                { kind: 'WEBHOOK', integrationId: 'hook-a' },
            ])
        );
    });

    it('names each task from event and destination', async () => {
        const { service, integrations, links, cloudTasks } = setup();
        integrations.findActive.mockResolvedValue([
            bot,
            webhook('hook-a', [HANDOFF]),
        ]);
        links.findActiveByIntegrations.mockResolvedValue([link('l1', 'u1')]);

        await service.fanOut(event);

        expect(cloudTasks.enqueue).toHaveBeenCalledWith(
            'integration-delivery',
            'deliver',
            { event, destination: { kind: 'CHAT', linkId: 'l1' } },
            { taskName: 'evt_1-l1' }
        );
        expect(cloudTasks.enqueue).toHaveBeenCalledWith(
            'integration-delivery',
            'deliver',
            {
                event,
                destination: { kind: 'WEBHOOK', integrationId: 'hook-a' },
            },
            { taskName: 'evt_1-hook-a' }
        );
    });

    it('sends a platform event to every active platform link', async () => {
        const { service, integrations, links, queued } = setup();
        const type = ENUM_WORKSPACE_EVENT.PLATFORM_WAITLIST_JOINED;
        integrations.findActive.mockResolvedValue([bot]);
        links.findActiveByIntegrations.mockResolvedValue([
            link('l1', 'admin-1'),
            link('l2', 'admin-2', [type]),
            link('l3', 'admin-3'),
        ]);

        await service.fanOut({
            ...event,
            type,
            workspaceId: null,
            recipientIds: [],
        });

        expect(integrations.findActive).toHaveBeenCalledWith(null);
        expect(queued()).toEqual([
            { kind: 'CHAT', linkId: 'l1' },
            { kind: 'CHAT', linkId: 'l3' },
        ]);
    });

    it('queues the others when one fails, then rejects so the task runs again', async () => {
        const { service, integrations, cloudTasks } = setup();
        integrations.findActive.mockResolvedValue([
            webhook('hook-a', [HANDOFF]),
            webhook('hook-b', [HANDOFF]),
        ]);
        cloudTasks.enqueue.mockRejectedValueOnce(new Error('queue down'));

        await expect(service.fanOut(event)).rejects.toThrow('queue down');

        expect(cloudTasks.enqueue).toHaveBeenCalledTimes(2);
    });

    it('delivers in-process without Cloud Tasks, each on its own', async () => {
        const { service, integrations, cloudTasks, delivery, fork } = setup();
        cloudTasks.isConfigured.mockReturnValue(false);
        integrations.findActive.mockResolvedValue([
            webhook('hook-a', [HANDOFF]),
            webhook('hook-b', [HANDOFF]),
        ]);
        delivery.deliver.mockRejectedValueOnce(new Error('HTTP 500'));

        await expect(service.fanOut(event)).resolves.toBeUndefined();

        expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        expect(delivery.deliver).toHaveBeenCalledTimes(2);
        expect(delivery.deliver).toHaveBeenCalledWith(event, {
            kind: 'WEBHOOK',
            integrationId: 'hook-b',
        });
        expect(fork).toHaveBeenCalledTimes(2);
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
