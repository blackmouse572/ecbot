import { Logger } from '@nestjs/common';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { RedisFailoverValueStore } from '@app/common/redis/redis-failover-value.store';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

describe('RedisFailoverValueStore', () => {
    const client = {
        set: jest.fn(),
        get: jest.fn(),
        getdel: jest.fn(),
        del: jest.fn(),
    };
    let failover: RedisFailoverService;
    let store: RedisFailoverValueStore;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.spyOn(Logger.prototype, 'error').mockImplementation(
            () => undefined
        );
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        Object.values(client).forEach(fn => fn.mockReset());
        failover = new RedisFailoverService();
        store = new RedisFailoverValueStore(
            { client } as unknown as RedisConnectionProvider,
            failover
        );
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it('stores in Redis with a TTL and spends with GETDEL', async () => {
        client.set.mockResolvedValue('OK');
        client.getdel.mockResolvedValue('v');

        await store.set('k', 'v', 5000);
        await expect(store.take('k')).resolves.toBe('v');

        expect(client.set).toHaveBeenCalledWith('k', 'v', 'PX', 5000);
        expect(client.getdel).toHaveBeenCalledWith('k');
    });

    it('keeps a value in memory while Redis is down, and spends it once', async () => {
        client.set.mockRejectedValue(new Error('down'));

        await store.set('k', 'v', 5000);

        await expect(store.get('k')).resolves.toBe('v');
        await expect(store.take('k')).resolves.toBe('v');
        await expect(store.take('k')).resolves.toBeNull();
    });

    it('still finds a value written during the outage after Redis is back', async () => {
        client.set.mockRejectedValueOnce(new Error('down'));
        await store.set('k', 'v', 60_000);
        jest.advanceTimersByTime(30_000);
        client.getdel.mockResolvedValue(null);

        await expect(store.take('k')).resolves.toBe('v');
        expect(client.getdel).toHaveBeenCalledWith('k');
    });

    it('forgets a fallback value after its TTL', async () => {
        client.set.mockRejectedValue(new Error('down'));
        await store.set('k', 'v', 1000);

        jest.advanceTimersByTime(1001);

        await expect(store.get('k')).resolves.toBeNull();
    });

    it('replays a code written during the outage into Redis, unless it was spent', async () => {
        client.set
            .mockRejectedValueOnce(new Error('down'))
            .mockResolvedValue('OK');
        client.get.mockResolvedValue(null);
        await store.set('kept', 'v', 60_000);
        await store.set('spent', 'w', 60_000);
        await store.take('spent');

        jest.advanceTimersByTime(30_000);
        await store.get('anything');
        for (let i = 0; i < 10; i++) await Promise.resolve();

        expect(client.set).toHaveBeenCalledWith('kept', 'v', 'PX', 30_000);
        expect(client.set).not.toHaveBeenCalledWith(
            'spent',
            expect.anything(),
            expect.anything(),
            expect.anything()
        );
        expect(client.del).toHaveBeenCalledWith('spent');
    });
});
