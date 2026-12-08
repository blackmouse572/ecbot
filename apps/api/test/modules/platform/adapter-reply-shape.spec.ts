import { PlatformAdapter } from '../../../src/modules/platform/adapters/platform-adapter.base';
import { PLATFORM_SLUG_TO_TYPE } from '../../../src/modules/platform/constants/platform-slug.constant';
import { PLATFORM_ADAPTERS as ADAPTERS } from '../../../src/modules/platform/constants/platform-adapters.constant';

// Every channel decides how a bot reply reaches the customer (who reads it,
// how much one message holds, whether it chains): apps/ai tells the model,
// and delivery sends it in that shape. A new channel must declare it.

// Only these may leave the size open: our own widget and API channel, and
// the two stub channels until they get a real adapter (then they must set
// their provider's limit and leave this list).
const NO_LIMIT = new Set([
    PLATFORM_SLUG_TO_TYPE.website,
    PLATFORM_SLUG_TO_TYPE.api,
    PLATFORM_SLUG_TO_TYPE.tiktok,
    PLATFORM_SLUG_TO_TYPE.shopee,
]);

const stub = new Proxy({}, { get: () => () => '' }) as any;

function instances(): PlatformAdapter[] {
    return ADAPTERS.map(
        Adapter => new (Adapter as any)(stub, stub, stub, stub)
    );
}

describe('capabilities.reply on every registered adapter', () => {
    it.each(instances().map(a => [a.type, a] as const))(
        '%s declares a sane reply shape',
        (_type, adapter) => {
            const { reply } = adapter.capabilities;
            expect(['public', 'private']).toContain(reply.audience);
            expect(reply.maxChars === null).toBe(NO_LIMIT.has(adapter.type));
            if (reply.maxChars !== null) {
                expect(Number.isInteger(reply.maxChars)).toBe(true);
                expect(reply.maxChars).toBeGreaterThan(0);
            }
            if (reply.chainedParts !== undefined) {
                expect(reply.maxChars).not.toBeNull();
                expect(reply.chainedParts).toBeGreaterThanOrEqual(2);
                expect(reply.chainedParts).toBeLessThanOrEqual(5);
            }
            // A public channel with a cap must say so, or the bot writes a DM.
            if (reply.audience === 'public') {
                expect(reply.maxChars).not.toBeNull();
            }
        }
    );

    it('has a slug for every adapter, which names it to the model', () => {
        const types = new Set(Object.values(PLATFORM_SLUG_TO_TYPE));
        for (const adapter of instances()) {
            expect(types.has(adapter.type)).toBe(true);
        }
    });

    it('keeps Threads public and chained, Instagram under its byte cap', () => {
        const byType = new Map(instances().map(a => [a.type, a]));
        const threads = byType.get(PLATFORM_SLUG_TO_TYPE.threads)!;
        expect(threads.capabilities.reply).toEqual({
            audience: 'public',
            maxChars: 500,
            chainedParts: 3,
        });
        const ig = byType.get(PLATFORM_SLUG_TO_TYPE.instagram)!;
        expect(ig.capabilities.reply.maxChars).toBeLessThan(750);
    });
});
