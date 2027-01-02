import { QueueClient } from '../../src/common/queue/queue.client';
import { CloudTasksQueueClient } from '../../src/worker/cloud-tasks-queue.client';

// The old client now forwards to whichever QueueClient driver is bound.
describe('CloudTasksQueueClient', () => {
    const queue = {
        isConfigured: jest.fn(() => true),
        enqueue: jest.fn(),
        cancel: jest.fn(),
        listPending: jest.fn(),
    };
    const client = new CloudTasksQueueClient(queue as unknown as QueueClient);

    it('maps taskName and scheduleTime onto the driver options', async () => {
        const when = new Date('2026-01-01T00:00:00.000Z');

        await client.enqueue(
            'email',
            'WELCOME',
            { a: 1 },
            { taskName: 'w-1', scheduleTime: when }
        );

        expect(queue.enqueue).toHaveBeenCalledWith(
            'email',
            'WELCOME',
            { a: 1 },
            { dedupeId: 'w-1', runAt: when }
        );
    });

    it('forwards deleteTask and maps listTasks records back', async () => {
        const when = new Date('2026-01-01T00:00:00.000Z');
        queue.listPending.mockResolvedValue([
            { dedupeId: 'f-1', runAt: when, payload: { jobName: 'fire' } },
        ]);

        await client.deleteTask('followup', 'f-1');

        expect(queue.cancel).toHaveBeenCalledWith('followup', 'f-1');
        await expect(client.listTasks('followup')).resolves.toEqual([
            {
                taskName: 'f-1',
                scheduleTime: when,
                payload: { jobName: 'fire' },
            },
        ]);
        expect(client.isConfigured()).toBe(true);
    });
});
