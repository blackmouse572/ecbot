import { ApiKeyService } from 'src/modules/api-key/services/api-key.service';

// The guard keeps API keys in a shared cache for an hour, so every change to
// a key must clear it, or a switched-off key would keep working.
describe('ApiKeyService clears the shared key cache', () => {
    function setup() {
        const repository = {
            save: jest.fn(async (row: unknown) => row),
            softDelete: jest.fn(async (row: unknown) => row),
            find: jest.fn(),
            deleteMany: jest.fn(),
        };
        const apiKeyCache = { forget: jest.fn() };
        const service = new ApiKeyService(
            { random: () => 'random' } as any,
            { get: () => 'test' } as any,
            { sha256: (value: string) => `sha:${value}` } as any,
            { create: () => new Date() } as any,
            repository as any,
            apiKeyCache as any
        );
        const key = () =>
            ({ id: 'k1', key: 'prod_abc', isActive: true }) as any;
        return { service, repository, apiKeyCache, key };
    }

    it.each([
        ['active', (s: ApiKeyService, k: any) => s.active(k)],
        ['inactive', (s: ApiKeyService, k: any) => s.inactive(k)],
        [
            'update',
            (s: ApiKeyService, k: any) => s.update(k, { name: 'New' } as any),
        ],
        [
            'updateDate',
            (s: ApiKeyService, k: any) =>
                s.updateDate(k, {
                    startDate: new Date(),
                    endDate: new Date(),
                } as any),
        ],
        ['reset', (s: ApiKeyService, k: any) => s.reset(k)],
        ['delete', (s: ApiKeyService, k: any) => s.delete(k)],
    ])('on %s', async (_name, change) => {
        const { service, apiKeyCache, key } = setup();

        await change(service, key());

        expect(apiKeyCache.forget).toHaveBeenCalledWith('prod_abc');
    });

    it('on a bulk delete, for every key it removes', async () => {
        const { service, repository, apiKeyCache } = setup();
        repository.find.mockResolvedValue([
            { key: 'prod_a' },
            { key: 'prod_b' },
        ]);

        await service.deleteMany({ type: 'SYSTEM' });

        expect(repository.find).toHaveBeenCalledWith(
            { type: 'SYSTEM' },
            undefined
        );
        expect(apiKeyCache.forget).toHaveBeenCalledWith('prod_a');
        expect(apiKeyCache.forget).toHaveBeenCalledWith('prod_b');
    });
});
