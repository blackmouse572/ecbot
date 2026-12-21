import { InboundAccountSkipCacheSubscriber } from '@app/modules/platform/services/inbound-account-skip-cache.subscriber';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { InboundAccountSkipCacheService } from '@app/modules/platform/services/inbound-account-skip-cache.service';
import {
    INBOUND_ACCOUNT_SKIP_RECHECK_MS,
    INBOUND_ACCOUNT_SKIP_TTL_MS,
} from '@app/modules/platform/constants/inbound-account-skip.constant';

function fakeCache() {
    const store = new Map<string, unknown>();
    return {
        store,
        get: jest.fn(async (key: string) => store.get(key)),
        set: jest.fn(async (key: string, value: unknown) => {
            store.set(key, value);
        }),
        del: jest.fn(async (key: string) => store.delete(key)),
    };
}

describe('InboundAccountSkipCacheService', () => {
    afterEach(() => jest.useRealTimers());

    it('remembers a channel with no agent for an hour', async () => {
        const cache = fakeCache();
        const skips = new InboundAccountSkipCacheService(cache as any);

        await skips.remember('page-1', {
            id: 'account-1',
            type: 'FACEBOOK_PAGE',
            deletedAt: undefined,
        } as any);

        expect(cache.set).toHaveBeenCalledWith(
            expect.stringContaining('page-1'),
            { id: 'account-1', type: 'FACEBOOK_PAGE', deletedAt: null },
            INBOUND_ACCOUNT_SKIP_TTL_MS
        );
        const found = await skips.get('page-1');
        expect(found).toMatchObject({
            id: 'account-1',
            type: 'FACEBOOK_PAGE',
            deletedAt: undefined,
            chatbot: undefined,
        });
    });

    it('gives a deleted channel back as deleted', async () => {
        const cache = fakeCache();
        const skips = new InboundAccountSkipCacheService(cache as any);
        const deletedAt = new Date('2026-12-06T12:03:47Z');

        await skips.remember('page-1', {
            id: 'account-1',
            type: 'FACEBOOK_PAGE',
            deletedAt,
        } as any);
        // Redis hands the date back as a string.
        cache.store.set(
            [...cache.store.keys()][0],
            JSON.parse(JSON.stringify([...cache.store.values()][0]))
        );

        expect((await skips.get('page-1'))?.deletedAt).toEqual(deletedAt);
    });

    it('knows nothing about a channel it never saw', async () => {
        const skips = new InboundAccountSkipCacheService(fakeCache() as any);

        expect(await skips.get('page-1')).toBeUndefined();
    });

    it('forgets a channel now and again once its change has committed', async () => {
        jest.useFakeTimers();
        const cache = fakeCache();
        const skips = new InboundAccountSkipCacheService(cache as any);

        skips.forget('page-1');
        expect(cache.del).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(INBOUND_ACCOUNT_SKIP_RECHECK_MS);
        expect(cache.del).toHaveBeenCalledTimes(2);
        expect(cache.del).toHaveBeenLastCalledWith(
            expect.stringContaining('page-1')
        );
    });

    it('treats a cache failure as a miss', async () => {
        const cache = fakeCache();
        cache.get.mockRejectedValue(new Error('down'));
        cache.set.mockRejectedValue(new Error('down'));
        const skips = new InboundAccountSkipCacheService(cache as any);

        await expect(skips.get('page-1')).resolves.toBeUndefined();
        await expect(
            skips.remember('page-1', { id: 'a', type: 'X' } as any)
        ).resolves.toBeUndefined();
    });
});

describe('InboundAccountSkipCacheSubscriber', () => {
    function setup(stored?: { externalId: string } | null) {
        const skips = { forget: jest.fn() };
        const eventManager = { registerSubscriber: jest.fn() };
        const findOne = jest.fn().mockResolvedValue(stored ?? null);
        const em = {
            getEventManager: () => eventManager,
            fork: () => ({ findOne }),
        };
        const subscriber = new InboundAccountSkipCacheSubscriber(
            em as any,
            skips as any
        );
        return { subscriber, skips, eventManager, findOne };
    }

    it('registers itself for account rows', () => {
        const { subscriber, eventManager } = setup();

        subscriber.onModuleInit();

        expect(eventManager.registerSubscriber).toHaveBeenCalledWith(
            subscriber
        );
        expect(subscriber.getSubscribedEntities()).toEqual([AccountEntity]);
    });

    it.each(['afterCreate', 'afterUpdate', 'afterUpsert', 'afterDelete'])(
        'forgets the channel on %s (agent linked or unlinked, switched on or off, deleted, restored)',
        hook => {
            const { subscriber, skips } = setup();

            (subscriber as any)[hook]({
                entity: { externalId: 'page-1' },
            });

            expect(skips.forget).toHaveBeenCalledWith('page-1');
        }
    );

    it('looks up the external id of an account linked by reference', async () => {
        // chatbot.accounts.add(em.getReference(AccountEntity, id)) flushes an
        // update whose entity carries only the id.
        const { subscriber, skips, findOne } = setup({ externalId: 'page-2' });

        subscriber.afterUpdate({ entity: { id: 'account-2' } } as any);
        await new Promise(setImmediate);

        expect(findOne).toHaveBeenCalledWith(
            AccountEntity,
            { id: 'account-2' },
            { fields: ['externalId'], filters: false }
        );
        expect(skips.forget).toHaveBeenCalledWith('page-2');
    });

    it('does nothing for a row with neither id nor external id', async () => {
        const { subscriber, skips, findOne } = setup();

        subscriber.afterUpdate({ entity: {} } as any);
        await new Promise(setImmediate);

        expect(findOne).not.toHaveBeenCalled();
        expect(skips.forget).not.toHaveBeenCalled();
    });
});
