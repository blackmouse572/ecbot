import { EcchoCatalogService } from 'src/modules/tool/services/eccho-catalog.service';

describe('EcchoCatalogService', () => {
    const overrides = { findBySlug: jest.fn(), findAllBySlug: jest.fn() };
    const settings = { findByKey: jest.fn() };
    const service = new EcchoCatalogService(overrides as any, settings as any);

    beforeEach(() => {
        jest.clearAllMocks();
        overrides.findAllBySlug.mockResolvedValue(new Map());
        overrides.findBySlug.mockResolvedValue(null);
        settings.findByKey.mockResolvedValue(null);
    });

    const withUrl = (fields: object = {}) =>
        new Map([
            ['kiotviet', { serverUrl: 'https://kv.example.com', ...fields }],
        ]);

    it('shows the code defaults when only the server URL was set', async () => {
        overrides.findAllBySlug.mockResolvedValue(withUrl());

        const page = await service.getToolkits({ limit: 10, offset: 0 });

        expect(page.items.map(i => i.slug)).toEqual(['kiotviet']);
        expect(page.items[0].name).toBe('KiotViet');
    });

    it('keeps a toolkit with no server URL off the marketplace', async () => {
        expect(
            (await service.getToolkits({ limit: 10, offset: 0 })).total
        ).toBe(0);
        expect(await service.getCategories()).toEqual([]);
        expect(
            (await service.listMerged()).find(t => t.slug === 'sapo')
        ).toMatchObject({ baseUrl: '' });
    });

    it('applies edited fields and falls back to defaults for null ones', async () => {
        overrides.findAllBySlug.mockResolvedValue(
            withUrl({
                name: 'KiotViet VN',
                description: null,
                categories: [{ id: 'pos', name: 'POS' }],
                disabled: false,
            })
        );

        const [item] = (await service.getToolkits({ limit: 10, offset: 0 }))
            .items;

        expect(item.name).toBe('KiotViet VN');
        expect(item.description).toContain('KiotViet retail');
        expect(item.categories).toEqual([{ id: 'pos', name: 'POS' }]);
    });

    it('hides a disabled toolkit from workspaces but not from admins', async () => {
        overrides.findAllBySlug.mockResolvedValue(withUrl({ disabled: true }));
        overrides.findBySlug.mockResolvedValue({ disabled: true });

        expect(
            (await service.getToolkits({ limit: 10, offset: 0 })).total
        ).toBe(0);
        expect(await service.getCategories()).toEqual([]);
        expect(await service.findMergedBySlug('kiotviet')).toMatchObject({
            disabled: true,
        });
    });

    it('uses the edited server URL without a trailing slash', async () => {
        overrides.findBySlug.mockResolvedValue({
            serverUrl: 'https://kv.example.com/',
        });

        expect(await service.findMergedBySlug('kiotviet')).toMatchObject({
            baseUrl: 'https://kv.example.com',
        });
    });
    describe('custom toolkits created by an admin', () => {
        const custom = {
            slug: 'nhanh',
            name: 'Nhanh.vn',
            description: null,
            logo: null,
            serverUrl: 'https://nhanh.example.com/',
            categories: null,
            disabled: false,
        };

        it('lists them next to the code toolkits with default paths', async () => {
            overrides.findAllBySlug.mockResolvedValue(
                new Map([['nhanh', custom]])
            );

            const items = await service.listMerged();

            expect(items.map(i => i.slug)).toEqual([
                'kiotviet',
                'sapo',
                'pancake',
                'haravan',
                'nhanh',
            ]);
            expect(items[4]).toMatchObject({
                name: 'Nhanh.vn',
                description: '',
                categories: [],
                baseUrl: 'https://nhanh.example.com',
                mcpPath: '/mcp',
                authorizePath: '/authorize',
                custom: true,
            });
            expect(items[0].custom).toBe(false);
        });

        it('finds one by slug, and shows it to workspaces unless disabled', async () => {
            overrides.findBySlug.mockResolvedValue(custom);
            overrides.findAllBySlug.mockResolvedValue(
                new Map([['nhanh', custom]])
            );

            expect(await service.findMergedBySlug('nhanh')).toMatchObject({
                slug: 'nhanh',
                custom: true,
            });
            expect(
                (await service.getToolkits({ limit: 10, offset: 0 })).items.map(
                    i => i.slug
                )
            ).toContain('nhanh');
        });

        it('ignores an override row that has no name or server URL', async () => {
            const broken = { ...custom, name: null };
            overrides.findBySlug.mockResolvedValue(broken);
            overrides.findAllBySlug.mockResolvedValue(
                new Map([['nhanh', broken]])
            );

            expect(await service.findMergedBySlug('nhanh')).toBeUndefined();
            expect((await service.listMerged()).map(i => i.slug)).not.toContain(
                'nhanh'
            );
        });
    });
});

describe('EcchoCatalogService: commerce toolkits', () => {
    const overrides = { findBySlug: jest.fn(), findAllBySlug: jest.fn() };
    const settings = { findByKey: jest.fn() };
    const service = new EcchoCatalogService(overrides as any, settings as any);
    const sapo = async () =>
        (await service.listMerged()).find(t => t.slug === 'sapo');

    beforeEach(() => {
        jest.clearAllMocks();
        overrides.findAllBySlug.mockResolvedValue(new Map());
        overrides.findBySlug.mockResolvedValue(null);
        settings.findByKey.mockResolvedValue(null);
    });
    afterEach(() => delete process.env['ECCHO_COMMERCE_MCP_URL']);

    it("points at the platform's path on the env commerce server", async () => {
        process.env['ECCHO_COMMERCE_MCP_URL'] = 'https://env.example.com/';

        expect(await sapo()).toMatchObject({
            baseUrl: 'https://env.example.com/sapo',
        });
    });

    it('uses the address saved in system settings over env', async () => {
        process.env['ECCHO_COMMERCE_MCP_URL'] = 'https://env.example.com';
        settings.findByKey.mockResolvedValue({
            value: 'https://saved.example.com/',
        });

        expect(await sapo()).toMatchObject({
            baseUrl: 'https://saved.example.com/sapo',
        });
        expect(settings.findByKey).toHaveBeenCalledWith(
            'ECCHO_COMMERCE_MCP_URL'
        );
        expect(await service.findDefaultBySlug('pancake')).toMatchObject({
            baseUrl: 'https://saved.example.com/pancake',
        });
    });

    it("keeps a toolkit's own server URL over the shared address", async () => {
        settings.findByKey.mockResolvedValue({
            value: 'https://saved.example.com',
        });
        overrides.findBySlug.mockResolvedValue({
            serverUrl: 'https://own.example.com/sapo',
        });

        expect(await service.findMergedBySlug('sapo')).toMatchObject({
            baseUrl: 'https://own.example.com/sapo',
        });
    });

    it('leaves the other toolkits alone', async () => {
        settings.findByKey.mockResolvedValue({
            value: 'https://saved.example.com',
        });

        expect(
            (await service.listMerged()).find(t => t.slug === 'kiotviet')
        ).toMatchObject({ baseUrl: '' });
    });
});
