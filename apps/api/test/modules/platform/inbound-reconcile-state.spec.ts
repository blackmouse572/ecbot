import { InboundReconcileStateService } from '../../../src/modules/platform/services/inbound-reconcile-state.service';

/** In-memory fake of the ioredis subset the state uses (SET NX EX / GET). */
function fakeRedis() {
    const store = new Map<string, string>();
    const client = {
        async set(key: string, value: string, ...args: unknown[]) {
            if (args.includes('NX') && store.has(key)) return null;
            store.set(key, value);
            return 'OK';
        },
        async get(key: string) {
            return store.get(key) ?? null;
        },
    };
    return { client } as any;
}

describe('InboundReconcileStateService', () => {
    it.each([
        ['Redis', true],
        ['memory (no Redis at boot)', false],
    ])('lets one sweep claim the hour (%s)', async (_label, available) => {
        const state = new InboundReconcileStateService(
            fakeRedis(),
            available as boolean
        );
        expect(await state.claimSweep()).toBe(true);
        expect(await state.claimSweep()).toBe(false);
    });

    it.each([
        ['Redis', true],
        ['memory (no Redis at boot)', false],
    ])(
        'remembers when each account was last swept (%s)',
        async (_label, available) => {
            const state = new InboundReconcileStateService(
                fakeRedis(),
                available as boolean
            );
            const at = new Date('2026-12-06T05:00:00Z');

            expect(await state.lastSweptAt('a1')).toBeUndefined();
            await state.markSwept('a1', at);
            expect(await state.lastSweptAt('a1')).toEqual(at);
            expect(await state.lastSweptAt('a2')).toBeUndefined();
        }
    );

    it('fails open when Redis errors after boot', async () => {
        const broken = {
            client: {
                set: jest.fn().mockRejectedValue(new Error('down')),
                get: jest.fn().mockRejectedValue(new Error('down')),
            },
        } as any;
        const state = new InboundReconcileStateService(broken, true);

        expect(await state.claimSweep()).toBe(true);
        expect(await state.lastSweptAt('a1')).toBeUndefined();
        await expect(
            state.markSwept('a1', new Date())
        ).resolves.toBeUndefined();
    });
});
