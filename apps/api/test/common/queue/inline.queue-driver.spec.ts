import { ConfigService } from '@nestjs/config';
import { InlineQueueDriver } from '../../../src/common/queue/drivers/inline.queue-driver';

describe('InlineQueueDriver', () => {
    const config = {
        get: jest.fn((key: string) => {
            const values: Record<string, string> = {
                'cloudTasks.systemApiKey': 'sys-key:sys-secret',
                'app.backendUrl': 'https://api.example.com',
            };
            return values[key];
        }),
    } as unknown as ConfigService;
    const fetchMock = jest.fn();
    let driver: InlineQueueDriver;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
        global.fetch = fetchMock as unknown as typeof fetch;
        driver = new InlineQueueDriver(config);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('is not a durable queue', () => {
        expect(driver.isConfigured()).toBe(false);
    });

    it('posts the job to the task route once the request is done', async () => {
        await driver.enqueue('email', 'WELCOME', { to: 'a@b.com' });
        expect(fetchMock).not.toHaveBeenCalled();

        await jest.runOnlyPendingTimersAsync();

        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.example.com/api/v1/system/tasks/email',
            {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-api-key': 'sys-key:sys-secret',
                },
                body: JSON.stringify({ jobName: 'WELCOME', to: 'a@b.com' }),
            }
        );
    });

    it('waits until runAt', async () => {
        await driver.enqueue(
            'followup',
            'fire',
            {},
            { runAt: new Date('2026-01-01T00:01:00.000Z') }
        );

        await jest.advanceTimersByTimeAsync(59_000);
        expect(fetchMock).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(1_000);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('waits past the setTimeout limit of about 24.8 days', async () => {
        await driver.enqueue(
            'followup',
            'fire',
            {},
            { runAt: new Date('2026-02-10T00:00:00.000Z') }
        );

        await jest.advanceTimersByTimeAsync(30 * 24 * 60 * 60 * 1000);
        expect(fetchMock).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(10 * 24 * 60 * 60 * 1000);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('ignores a second job with the same dedupeId while the first waits', async () => {
        await driver.enqueue('email', 'WELCOME', {}, { dedupeId: 'w-1' });
        await driver.enqueue('email', 'WELCOME', {}, { dedupeId: 'w-1' });

        await jest.runOnlyPendingTimersAsync();

        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('lists and cancels waiting jobs', async () => {
        const runAt = new Date('2026-01-01T01:00:00.000Z');
        await driver.enqueue(
            'followup',
            'fire',
            { conversationId: 'c-1' },
            { dedupeId: 'f-1', runAt }
        );

        await expect(driver.listPending('followup')).resolves.toEqual([
            {
                dedupeId: 'f-1',
                runAt,
                payload: { jobName: 'fire', conversationId: 'c-1' },
            },
        ]);
        await expect(driver.listPending('email')).resolves.toEqual([]);

        await driver.cancel('followup', 'f-1');
        await jest.runAllTimersAsync();

        expect(fetchMock).not.toHaveBeenCalled();
        await expect(driver.listPending('followup')).resolves.toEqual([]);
    });

    it('logs a failed job instead of throwing', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 500 });

        await driver.enqueue('email', 'WELCOME', {});

        await expect(jest.runOnlyPendingTimersAsync()).resolves.toBeUndefined();
    });
});
