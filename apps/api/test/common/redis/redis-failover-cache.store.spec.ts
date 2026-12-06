import { Logger } from '@nestjs/common';
import KeyvRedis from '@keyv/redis';
import { RedisFailoverCacheStore } from '@app/common/redis/redis-failover-cache.store';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';

jest.mock('@sentry/nestjs', () => ({ captureMessage: jest.fn() }));

describe('RedisFailoverCacheStore', () => {
    const redis = {
        get: jest.fn(),
        set: jest.fn(),
        delete: jest.fn(),
        clear: jest.fn(),
        disconnect: jest.fn(),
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
});
