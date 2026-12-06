import { InboundEventDedupeService } from '../../../src/modules/platform/services/inbound-event-dedupe.service';
import { INBOUND_EVENT_DEDUPE_TTL_SECONDS } from '../../../src/modules/platform/constants/inbound-event-dedupe.constant';
import { RECONCILE_LOOKBACK_SECONDS } from '../../../src/modules/platform/constants/inbound-reconciliation.constant';
import { redisFailover } from '../../helpers/redis-failover.helper';

/**
 * Minimal in-memory fake of the ioredis subset the seam uses (SET NX EX),
 * mirroring generation-lease.spec.ts's fakeRedis pattern.
 */
function fakeRedis() {
    const store = new Set<string>();
    const client = {
        async set(
            key: string,
            _value: string,
            _ex: 'EX',
            _ttl: number,
            nx: 'NX'
        ) {
            if (nx === 'NX' && store.has(key)) return null;
            store.add(key);
            return 'OK';
        },
        async del(key: string) {
            return store.delete(key) ? 1 : 0;
        },
    };
    return { client } as any;
}

describe('InboundEventDedupeService (candidate 1)', () => {
    let dedupe: InboundEventDedupeService;

    beforeEach(() => {
        dedupe = new InboundEventDedupeService(fakeRedis(), redisFailover());
    });

    it('claims a (platform, externalMessageId) pair the first time it is seen', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
    });

    it('refuses the claim on redelivery of the same pair', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(false);
    });

    // A turn that fails releases its claim so the retry can rerun it.
    it('re-claims after release', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        await dedupe.release('TELEGRAM', 'msg-1');
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
    });

    it('tracks claims per platform independently — same message id, different platform', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claim('MESSENGER', 'msg-1')).toBe(true);
    });

    it('tracks claims per externalMessageId independently — same platform, different message', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claim('TELEGRAM', 'msg-2')).toBe(true);
    });
});

describe('InboundEventDedupeService — while Redis is failing', () => {
    let dedupe: InboundEventDedupeService;

    beforeEach(() => {
        dedupe = new InboundEventDedupeService(
            fakeRedis(),
            redisFailover(false)
        );
    });

    afterEach(() => {});

    it('claims and refuses redelivery in-process without touching Redis', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(false);
    });

    it('re-claims after release', async () => {
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        await dedupe.release('TELEGRAM', 'msg-1');
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
    });
});

describe('INBOUND_EVENT_DEDUPE_TTL_SECONDS', () => {
    it('outlives the reconciliation lookback so a backfilled message is never re-run', () => {
        // Cloud Tasks only rejects a reused task name for ~1h, so this claim is
        // the only dedupe for reconciliation backfill.
        expect(INBOUND_EVENT_DEDUPE_TTL_SECONDS).toBeGreaterThan(
            RECONCILE_LOOKBACK_SECONDS
        );
    });
});

describe('InboundEventDedupeService enqueue marker', () => {
    it('is separate from the Turn claim, so marking an enqueue never blocks the Turn', async () => {
        const dedupe = new InboundEventDedupeService(
            fakeRedis(),
            redisFailover()
        );

        expect(await dedupe.claimEnqueue('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claimEnqueue('TELEGRAM', 'msg-1')).toBe(false);
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
    });

    it('can be released so a failed enqueue is retried', async () => {
        const dedupe = new InboundEventDedupeService(
            fakeRedis(),
            redisFailover()
        );

        await dedupe.claimEnqueue('TELEGRAM', 'msg-1');
        await dedupe.releaseEnqueue('TELEGRAM', 'msg-1');
        expect(await dedupe.claimEnqueue('TELEGRAM', 'msg-1')).toBe(true);
    });

    it('works in-process while Redis is failing', async () => {
        const dedupe = new InboundEventDedupeService(
            fakeRedis(),
            redisFailover(false)
        );

        expect(await dedupe.claimEnqueue('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claimEnqueue('TELEGRAM', 'msg-1')).toBe(false);
    });

    // A suspended Upstash answers every command with an ERR reply: the
    // webhook must still be deduped, not fail with a 5xx.
    it('falls back to memory when Redis starts failing mid-run', async () => {
        const redis = fakeRedis();
        redis.client.set = jest
            .fn()
            .mockRejectedValue(new Error('ERR max requests limit exceeded'));
        const dedupe = new InboundEventDedupeService(redis, redisFailover());

        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(false);
        expect(redis.client.set).toHaveBeenCalledTimes(1);
    });

    describe('across an outage', () => {
        const settle = async () => {
            for (let i = 0; i < 10; i++) await Promise.resolve();
        };

        beforeEach(() => jest.useFakeTimers());
        afterEach(() => jest.useRealTimers());

        // A Turn that fails during the outage releases its claim: the older
        // Redis claim must go too, or the retry after recovery is dropped.
        it('replays a release so the retry after recovery is not dropped', async () => {
            const redis = fakeRedis();
            const realSet = redis.client.set;
            const dedupe = new InboundEventDedupeService(
                redis,
                redisFailover()
            );
            expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);

            redis.client.set = jest.fn().mockRejectedValue(new Error('down'));
            await dedupe.claim('TELEGRAM', 'msg-2');
            await dedupe.release('TELEGRAM', 'msg-1');

            jest.advanceTimersByTime(30_000);
            redis.client.set = realSet;
            await dedupe.claim('TELEGRAM', 'other');
            await settle();

            expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);
        });

        it('replays a claim so a redelivery after recovery is still a duplicate', async () => {
            const redis = fakeRedis();
            const realSet = redis.client.set;
            const dedupe = new InboundEventDedupeService(
                redis,
                redisFailover()
            );

            redis.client.set = jest.fn().mockRejectedValue(new Error('down'));
            expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(true);

            jest.advanceTimersByTime(30_000);
            redis.client.set = realSet;
            await dedupe.claim('TELEGRAM', 'other');
            await settle();

            expect(await dedupe.claim('TELEGRAM', 'msg-1')).toBe(false);
        });
    });
});
