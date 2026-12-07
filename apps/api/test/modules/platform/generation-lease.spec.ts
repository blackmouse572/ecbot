import { GenerationLeaseService } from '../../../src/modules/platform/services/generation-lease.service';
import { redisFailover } from '../../helpers/redis-failover.helper';

/**
 * Minimal in-memory fake of the ioredis subset the lease uses (INCR/EXPIRE/GET).
 * This is the second adapter the seam justifies — Redis in prod, this in tests.
 */
function fakeRedis() {
    const store = new Map<string, number>();
    const client = {
        async incr(key: string) {
            const next = (store.get(key) ?? 0) + 1;
            store.set(key, next);
            return next;
        },
        async expire() {
            return 1;
        },
        async get(key: string) {
            return store.has(key) ? String(store.get(key)) : null;
        },
    };
    return { client } as any;
}

describe('GenerationLeaseService (candidate 2)', () => {
    let lease: GenerationLeaseService;

    beforeEach(() => {
        lease = new GenerationLeaseService(fakeRedis(), redisFailover());
    });

    it('starts at epoch 0 and bumps monotonically', async () => {
        expect(await lease.current('c1')).toBe(0);
        expect(await lease.bump('c1')).toBe(1);
        expect(await lease.bump('c1')).toBe(2);
        expect(await lease.current('c1')).toBe(2);
    });

    it('isCurrent holds until a newer bump supersedes the captured epoch', async () => {
        await lease.bump('c1'); // epoch 1
        const myEpoch = await lease.current('c1');
        expect(await lease.isCurrent('c1', myEpoch)).toBe(true);

        await lease.bump('c1'); // a newer message → epoch 2
        expect(await lease.isCurrent('c1', myEpoch)).toBe(false);
    });

    it('tracks epochs per conversation independently', async () => {
        await lease.bump('a');
        await lease.bump('a');
        await lease.bump('b');
        expect(await lease.current('a')).toBe(2);
        expect(await lease.current('b')).toBe(1);
    });
});

describe('GenerationLeaseService — while Redis is failing', () => {
    let lease: GenerationLeaseService;

    beforeEach(() => {
        lease = new GenerationLeaseService(fakeRedis(), redisFailover(false));
    });

    // Negative, so a memory epoch is never compared with a Redis one.
    it('bumps in-process without touching Redis, with negative epochs', async () => {
        expect(await lease.current('c1')).toBe(0);
        expect(await lease.bump('c1')).toBe(-1);
        expect(await lease.bump('c1')).toBe(-2);
        expect(await lease.current('c1')).toBe(-2);
    });

    it('isCurrent still detects supersession', async () => {
        await lease.bump('c1');
        const myEpoch = await lease.current('c1');
        expect(await lease.isCurrent('c1', myEpoch)).toBe(true);

        await lease.bump('c1');
        expect(await lease.isCurrent('c1', myEpoch)).toBe(false);
    });
});

describe('GenerationLeaseService — across an outage', () => {
    // A reply that started during the outage must still go out after
    // recovery, unless a newer message arrived.
    it('keeps a memory epoch current after recovery until a newer bump', async () => {
        const failover = redisFailover();
        const lease = new GenerationLeaseService(fakeRedis(), failover);
        await lease.bump('c1'); // Redis epoch 1, before the outage

        Object.assign(failover, { skipUntil: Number.MAX_SAFE_INTEGER });
        const myEpoch = await lease.bump('c1');
        Object.assign(failover, { skipUntil: 0 });

        expect(await lease.isCurrent('c1', myEpoch)).toBe(true);
        await lease.bump('c1');
        expect(await lease.isCurrent('c1', myEpoch)).toBe(false);
    });

    it('keeps a Redis epoch current while Redis fails, unless a newer message was bumped in memory', async () => {
        const redis = fakeRedis();
        const failover = redisFailover();
        const lease = new GenerationLeaseService(redis, failover);
        const myEpoch = await lease.bump('c1');

        Object.assign(failover, { skipUntil: Number.MAX_SAFE_INTEGER });

        expect(await lease.isCurrent('c1', myEpoch)).toBe(true);
        await lease.bump('c1');
        expect(await lease.isCurrent('c1', myEpoch)).toBe(false);
    });
});
