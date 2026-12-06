import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import {
    ENUM_REDIS_FAILOVER_CLIENT,
    REDIS_FAILOVER_SKIP_MS,
    REDIS_FAILOVER_TIMEOUT_MS,
} from '@app/common/redis/redis-failover.constant';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

describe('RedisFailoverService', () => {
    // SAFETY: jest.mock above replaces both with jest.fn().
    const captureMessage = Sentry.captureMessage as jest.Mock;
    const captureException = Sentry.captureException as jest.Mock;
    let failover: RedisFailoverService;
    let warn: jest.SpyInstance;

    const down = () =>
        Promise.reject(new Error('ERR max requests limit exceeded'));
    const flush = async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
    };

    beforeEach(() => {
        jest.useFakeTimers({ now: new Date('2026-12-06T00:00:00Z') });
        captureMessage.mockReset();
        captureException.mockReset();
        warn = jest
            .spyOn(Logger.prototype, 'warn')
            .mockImplementation(() => undefined);
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        failover = new RedisFailoverService(ENUM_REDIS_FAILOVER_CLIENT.QUEUE);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it('returns the Redis answer when Redis works', async () => {
        const fallback = jest.fn(() => 'memory');

        await expect(failover.run(async () => 'redis', fallback)).resolves.toBe(
            'redis'
        );
        expect(fallback).not.toHaveBeenCalled();
        expect(captureException).not.toHaveBeenCalled();
    });

    it('answers from the fallback when Redis fails, and reports the outage to Sentry once', async () => {
        await expect(failover.run(down, () => 'memory')).resolves.toBe(
            'memory'
        );

        expect(captureException).toHaveBeenCalledTimes(1);
        expect(captureException).toHaveBeenCalledWith(
            expect.any(Error),
            expect.objectContaining({
                level: 'error',
                fingerprint: ['redis-failover', 'down', 'queue'],
                tags: { redis_client: 'queue' },
            })
        );
    });

    it('skips Redis for 30 s after a failure, then tries again', async () => {
        const primary = jest.fn().mockRejectedValueOnce(new Error('down'));

        await failover.run(primary, () => 'memory');
        primary.mockResolvedValue('redis');

        await expect(failover.run(primary, () => 'memory')).resolves.toBe(
            'memory'
        );
        expect(primary).toHaveBeenCalledTimes(1);
        expect(failover.skipping).toBe(true);

        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);

        await expect(failover.run(primary, () => 'memory')).resolves.toBe(
            'redis'
        );
        expect(primary).toHaveBeenCalledTimes(2);
        expect(failover.skipping).toBe(false);
    });

    it('logs every failure but reports the outage once, then the recovery as a warning', async () => {
        await failover.run(down, () => 0);
        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);
        await failover.run(
            () => Promise.reject(new Error('WRONGTYPE')),
            () => 0
        );

        expect(warn).toHaveBeenCalledTimes(2);
        expect(warn).toHaveBeenLastCalledWith(
            expect.stringContaining('WRONGTYPE')
        );
        expect(captureException).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);
        await failover.run(
            async () => 1,
            () => 0
        );

        // Info events are dropped by instrument.ts, so the recovery is a warning.
        expect(captureMessage).toHaveBeenCalledWith(
            'Redis recovered',
            expect.objectContaining({
                level: 'warning',
                fingerprint: ['redis-failover', 'recovered', 'queue'],
                extra: { downForSeconds: 60, replays: 0 },
            })
        );
    });

    it('falls back when Redis hangs instead of waiting for it', async () => {
        const hang = () => new Promise<string>(() => undefined);

        const answer = failover.run(hang, () => 'memory');
        jest.advanceTimersByTime(REDIS_FAILOVER_TIMEOUT_MS);

        await expect(answer).resolves.toBe('memory');
        expect(failover.skipping).toBe(true);
    });

    it('replays writes made on the fallback, in order, once Redis answers again', async () => {
        const order: string[] = [];

        await failover.run(
            down,
            () => undefined,
            async () => {
                order.push('claim');
            }
        );
        await failover.run(
            down,
            () => undefined,
            async () => {
                order.push('release');
            }
        );
        expect(order).toEqual([]);

        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);
        await failover.run(
            async () => 'ok',
            () => 'memory'
        );
        await flush();

        expect(order).toEqual(['claim', 'release']);
    });

    it('keeps the rest of the replays when Redis fails again while replaying', async () => {
        const second = jest.fn().mockResolvedValue(undefined);

        await failover.run(down, () => undefined, down);
        await failover.run(down, () => undefined, second);
        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);
        await failover.run(
            async () => 'ok',
            () => 'memory'
        );
        await flush();

        expect(second).not.toHaveBeenCalled();
        expect(failover.skipping).toBe(true);
    });
});
