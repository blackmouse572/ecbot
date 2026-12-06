import { ChannelRateLimitService } from '../../../src/modules/platform/services/channel-rate-limit.service';
import { redisFailover } from '../../helpers/redis-failover.helper';

function makeService() {
    const counters = new Map<string, number>();
    const expires: string[] = [];
    const client = {
        incr: jest.fn(async (key: string) => {
            const next = (counters.get(key) ?? 0) + 1;
            counters.set(key, next);
            return next;
        }),
        set: jest.fn(
            async (
                key: string,
                _v: number,
                _ex: 'EX',
                _s: number,
                _nx: 'NX'
            ) => {
                if (counters.has(key)) return null;
                counters.set(key, 0);
                expires.push(key);
                return 'OK';
            }
        ),
    };
    const redis = { client };
    const service = new ChannelRateLimitService(redis as any, redisFailover());
    return { service, client, counters, expires };
}

describe('ChannelRateLimitService.claim', () => {
    it('allows calls up to the limit and rejects past it', async () => {
        const { service } = makeService();

        for (let i = 0; i < 3; i++) {
            expect(await service.claim('api:cred-1', 3, 60)).toBe(true);
        }
        expect(await service.claim('api:cred-1', 3, 60)).toBe(false);
    });

    it('counts each key independently', async () => {
        const { service } = makeService();

        expect(await service.claim('api:cred-1', 1, 60)).toBe(true);
        expect(await service.claim('api:cred-1', 1, 60)).toBe(false);
        expect(await service.claim('api:cred-2', 1, 60)).toBe(true);
    });

    // The TTL comes with the key (SET NX EX) before INCR, so a call that
    // times out between the two can never leave a counter without a TTL.
    it('creates the window with its TTL before counting, once per window', async () => {
        const { service, client, expires } = makeService();

        await service.claim('api:cred-1', 5, 60);
        await service.claim('api:cred-1', 5, 60);

        expect(client.set).toHaveBeenCalledWith(
            'channel-rate:api:cred-1',
            0,
            'EX',
            60,
            'NX'
        );
        expect(client.set.mock.invocationCallOrder[0]).toBeLessThan(
            client.incr.mock.invocationCallOrder[0]
        );
        expect(expires).toEqual(['channel-rate:api:cred-1']);
    });

    it('counts atomically via INCR, not read-modify-write', async () => {
        const { service, client } = makeService();

        await service.claim('api:cred-1', 5, 60);

        expect(client.incr).toHaveBeenCalledWith('channel-rate:api:cred-1');
    });

    it('counts in memory when Redis is unreachable rather than blocking traffic', async () => {
        const client = {
            set: jest.fn(async () => {
                throw new Error('redis down');
            }),
            incr: jest.fn(),
        };
        const service = new ChannelRateLimitService(
            { client } as any,
            redisFailover()
        );

        expect(await service.claim('api:cred-1', 1, 60)).toBe(true);
    });
});

describe('ChannelRateLimitService.reset', () => {
    it('never throws when Redis is unreachable', async () => {
        const client = {
            del: jest.fn(async () => {
                throw new Error('redis down');
            }),
        };
        const service = new ChannelRateLimitService(
            { client } as any,
            redisFailover()
        );

        await expect(service.reset('alert:acc-1')).resolves.toBeUndefined();
    });
});

describe('ChannelRateLimitService.claim — while Redis is failing', () => {
    const services: ChannelRateLimitService[] = [];

    function makeInMemoryService() {
        const client = { incr: jest.fn(), expire: jest.fn() };
        const service = new ChannelRateLimitService(
            { client } as any,
            redisFailover(false)
        );
        services.push(service);
        return service;
    }

    it('enforces the limit in-process without touching Redis', async () => {
        const service = makeInMemoryService();

        for (let i = 0; i < 3; i++) {
            expect(await service.claim('api:cred-1', 3, 60)).toBe(true);
        }
        expect(await service.claim('api:cred-1', 3, 60)).toBe(false);
    });

    it('resets the window once it expires', async () => {
        jest.useFakeTimers().setSystemTime(0);
        const service = makeInMemoryService();

        expect(await service.claim('api:cred-1', 1, 1)).toBe(true);
        expect(await service.claim('api:cred-1', 1, 1)).toBe(false);

        jest.setSystemTime(1001);
        expect(await service.claim('api:cred-1', 1, 1)).toBe(true);

        jest.useRealTimers();
    });
});
