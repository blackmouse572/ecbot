import { Logger } from '@nestjs/common';
import KeyvRedis from '@keyv/redis';
import { RedisFailoverCacheStore } from '@app/common/redis/redis-failover-cache.store';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

describe('RedisFailoverCacheStore', () => {
    const redis = {
        get: jest.fn(),
        set: jest.fn(),
        delete: jest.fn(),
        clear: jest.fn(),
        disconnect: jest.fn(),
        on: jest.fn(),
        namespace: undefined as string | undefined,
    };
    let store: RedisFailoverCacheStore;

    beforeEach(() => {
        jest.spyOn(Logger.prototype, 'error').mockImplementation(
            () => undefined
        );
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        Object.values(redis).forEach(
            v => typeof v === 'function' && (v as jest.Mock).mockReset()
        );
        store = new RedisFailoverCacheStore(
            redis as unknown as KeyvRedis<unknown>,
            new RedisFailoverService()
        );
    });

    afterEach(() => jest.restoreAllMocks());

    it('reads and writes Redis while it works', async () => {
        redis.get.mockResolvedValue('v');
        redis.set.mockResolvedValue(undefined);

        await store.set('k', 'v', 1000);
        await expect(store.get('k')).resolves.toBe('v');
        expect(redis.set).toHaveBeenCalledWith('k', 'v', 1000);
    });

    it('keeps keys in the Redis namespace Keyv sets, so stored sessions survive the switch', () => {
        store.namespace = 'keyv';

        expect(redis.namespace).toBe('keyv');
        expect(store.namespace).toBe('keyv');
    });

    it('serves values written while Redis is down from memory', async () => {
        redis.set.mockRejectedValue(
            new Error('ERR max requests limit exceeded')
        );

        await store.set('k', 'v', 1000);

        await expect(store.get('k')).resolves.toBe('v');
        expect(redis.get).not.toHaveBeenCalled();
    });

    it('lets a fallback entry expire with its TTL', async () => {
        jest.useFakeTimers();
        redis.set.mockRejectedValue(new Error('down'));

        await store.set('k', 'v', 1000);
        jest.advanceTimersByTime(1001);

        await expect(store.get('k')).resolves.toBeUndefined();
        jest.useRealTimers();
    });

    it('deletes from memory too, so a logout during an outage sticks', async () => {
        redis.set.mockRejectedValue(new Error('down'));
        await store.set('k', 'v');

        await store.delete('k');

        await expect(store.get('k')).resolves.toBeUndefined();
    });

    // A logout during the outage must still be a logout once Redis is back,
    // and a login made during it must still work.
    it('replays deletes and writes made during the outage into Redis', async () => {
        jest.useFakeTimers();
        redis.set.mockRejectedValueOnce(new Error('down'));
        await store.set('new-login', 'v', 60_000);
        await store.delete('old-login');
        expect(redis.delete).not.toHaveBeenCalled();

        jest.advanceTimersByTime(30_000);
        redis.get.mockResolvedValue(undefined);
        redis.set.mockResolvedValue(undefined);
        redis.delete.mockResolvedValue(true);
        await store.get('anything');
        for (let i = 0; i < 5; i++) await Promise.resolve();

        expect(redis.set).toHaveBeenLastCalledWith('new-login', 'v', 30_000);
        expect(redis.delete).toHaveBeenCalledWith('old-login');
        jest.useRealTimers();
    });

    it('forwards KeyvRedis errors to Keyv', () => {
        const heard = jest.fn();
        store.on('error', heard);
        const forward = redis.on.mock.calls.find(([e]) => e === 'error')![1];

        forward(new Error('Socket closed unexpectedly'));

        expect(heard).toHaveBeenCalledWith(expect.any(Error));
    });
});
