import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import {
    REDIS_FAILOVER_SKIP_MS,
    REDIS_FAILOVER_TIMEOUT_MS,
} from '@app/common/redis/redis-failover.constant';

jest.mock('@sentry/nestjs', () => ({ captureMessage: jest.fn() }));

describe('RedisFailoverService', () => {
    const capture = Sentry.captureMessage as jest.Mock;
    let failover: RedisFailoverService;

    beforeEach(() => {
        jest.useFakeTimers({ now: new Date('2026-12-06T00:00:00Z') });
        capture.mockReset();
        jest.spyOn(Logger.prototype, 'error').mockImplementation(
            () => undefined
        );
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        failover = new RedisFailoverService();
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
        expect(capture).not.toHaveBeenCalled();
    });

    it('answers from the fallback when Redis fails, and reports it to Sentry once', async () => {
        const down = () =>
            Promise.reject(new Error('ERR max requests limit exceeded'));

        await expect(failover.run(down, () => 'memory')).resolves.toBe(
            'memory'
        );

        expect(capture).toHaveBeenCalledTimes(1);
        expect(capture).toHaveBeenCalledWith(
            'Redis down: running on fallback',
            expect.objectContaining({
                level: 'error',
                fingerprint: ['redis-failover', 'down'],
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

    it('does not report again while Redis stays down, and reports the recovery', async () => {
        const down = () => Promise.reject(new Error('down'));

        await failover.run(down, () => 0);
        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);
        await failover.run(down, () => 0);
        expect(capture).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(REDIS_FAILOVER_SKIP_MS);
        await failover.run(
            async () => 1,
            () => 0
        );

        expect(capture).toHaveBeenCalledTimes(2);
        expect(capture).toHaveBeenLastCalledWith(
            'Redis recovered',
            expect.objectContaining({
                level: 'info',
                fingerprint: ['redis-failover', 'recovered'],
                extra: { downForSeconds: 60 },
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
});
