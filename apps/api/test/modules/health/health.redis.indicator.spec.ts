import { HealthRedisIndicator } from '@app/modules/health/indicators/health.redis.indicator';
import { redisFailover } from '../../helpers/redis-failover.helper';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

// Minimal stand-in for Terminus' HealthIndicatorService: `.check(key)` returns
// an object whose `.up()` / `.down()` echo the key + status so assertions stay simple.
function makeIndicatorService() {
    return {
        check: (key: string) => ({
            up: (data?: Record<string, unknown>) => ({
                [key]: { status: 'up', ...data },
            }),
            down: (message?: string) => ({
                [key]: { status: 'down', message },
            }),
        }),
    };
}

describe('HealthRedisIndicator', () => {
    const ping = jest.fn();
    const redis = { client: { ping } };

    function build(redisAvailable = true) {
        return new HealthRedisIndicator(
            redis as any,
            redisFailover(redisAvailable),
            makeIndicatorService() as any
        );
    }

    beforeEach(() => {
        ping.mockReset();
    });

    it('returns up when the queue Redis client replies PONG', async () => {
        ping.mockResolvedValue('PONG');

        const result = await build().isHealthy('redis');

        expect(ping).toHaveBeenCalledTimes(1);
        expect(result).toEqual({ redis: { status: 'up' } });
    });

    // Every Redis use answers from its fallback while Redis fails, so the
    // instance still serves: not-ready would only block rolling deploys.
    it('stays up in fallback mode when the ping fails', async () => {
        ping.mockRejectedValue(new Error('ECONNREFUSED'));

        const result = await build().isHealthy('redis');

        expect(result).toEqual({ redis: { status: 'up', mode: 'fallback' } });
    });

    it('returns down when Redis answers something other than PONG', async () => {
        ping.mockResolvedValue('WEIRD');

        const result = await build().isHealthy('redis');

        expect(result.redis.status).toBe('down');
        expect(result.redis.message).toContain('WEIRD');
    });

    it('does not ping while this instance is skipping Redis', async () => {
        const result = await build(false).isHealthy('redis');

        expect(ping).not.toHaveBeenCalled();
        expect(result).toEqual({ redis: { status: 'up', mode: 'fallback' } });
    });
});
