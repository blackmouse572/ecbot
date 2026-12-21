import { ApiKeyCacheService } from '@app/modules/api-key/services/api-key-cache.service';
import { API_KEY_SHARED_CACHE_TTL_MS } from '@app/modules/api-key/constants/api-key.constant';

function fakeCache() {
    const store = new Map<string, unknown>();
    return {
        store,
        get: jest.fn(async (key: string) => store.get(key)),
        set: jest.fn(async (key: string, value: unknown) => {
            // Redis keeps JSON: dates come back as strings.
            store.set(key, JSON.parse(JSON.stringify(value)));
        }),
        del: jest.fn(async (key: string) => store.delete(key)),
    };
}

const row = {
    id: 'key-id',
    name: 'Cloud Tasks',
    key: 'prod_abc',
    type: 'SYSTEM',
    hash: 'sha256-of-key-and-secret',
    isActive: true,
    startDate: new Date('2026-01-01T00:00:00Z'),
    endDate: new Date('2027-01-01T00:00:00Z'),
    createdAt: new Date(),
};

describe('ApiKeyCacheService', () => {
    it('keeps only what the guard checks, for an hour, and gives dates back', async () => {
        const cache = fakeCache();
        const keys = new ApiKeyCacheService(cache as any);

        await keys.set(row as any);

        expect(cache.set).toHaveBeenCalledWith(
            expect.stringContaining('prod_abc'),
            {
                id: 'key-id',
                name: 'Cloud Tasks',
                key: 'prod_abc',
                type: 'SYSTEM',
                hash: 'sha256-of-key-and-secret',
                isActive: true,
                startDate: row.startDate,
                endDate: row.endDate,
            },
            API_KEY_SHARED_CACHE_TTL_MS
        );
        const found = await keys.get('prod_abc');
        expect(found?.startDate).toEqual(row.startDate);
        expect(found?.endDate).toEqual(row.endDate);
        expect(found?.hash).toBe('sha256-of-key-and-secret');
    });

    it('keeps a key with no dates without inventing them', async () => {
        const keys = new ApiKeyCacheService(fakeCache() as any);

        await keys.set({
            ...row,
            startDate: undefined,
            endDate: undefined,
        } as any);

        const found = await keys.get('prod_abc');
        expect(found?.startDate).toBeUndefined();
        expect(found?.endDate).toBeUndefined();
    });

    it('forgets a key', async () => {
        const cache = fakeCache();
        const keys = new ApiKeyCacheService(cache as any);
        await keys.set(row as any);

        await keys.forget('prod_abc');

        expect(await keys.get('prod_abc')).toBeUndefined();
    });

    it('treats a cache failure as a miss', async () => {
        const cache = fakeCache();
        cache.get.mockRejectedValue(new Error('down'));
        cache.set.mockRejectedValue(new Error('down'));
        cache.del.mockRejectedValue(new Error('down'));
        const keys = new ApiKeyCacheService(cache as any);

        await expect(keys.get('prod_abc')).resolves.toBeUndefined();
        await expect(keys.set(row as any)).resolves.toBeUndefined();
        await expect(keys.forget('prod_abc')).resolves.toBeUndefined();
    });
});
