import { AccountRestoreService } from 'src/modules/account/services/account-restore.service';
import { RedisFailoverValueStore } from '@app/common/redis/redis-failover-value.store';
import { redisFailover } from '../../../helpers/redis-failover.helper';

describe('AccountRestoreService', () => {
    const setup = (rows: Record<string, any>, redisAvailable = true) => {
        const store = new Map<string, string>();
        const redis = {
            client: {
                set: jest.fn(async (key: string, value: string) => {
                    store.set(key, value);
                    return 'OK';
                }),
                get: jest.fn(async (key: string) => store.get(key) ?? null),
                del: jest.fn(async (key: string) => Number(store.delete(key))),
            },
        };
        const accountRepository = {
            findOne: jest.fn(async ({ id, deletedAt }: any) => {
                const row = rows[id];
                if (!row) return null;
                if (deletedAt === null && row.deletedAt) return null;
                return row;
            }),
            updateRaw: jest.fn(async ({ id }: any, data: any) => {
                Object.assign(rows[id], data);
                return 1;
            }),
        };
        const platform = { onRestore: jest.fn() };
        const getService = jest.fn(() => platform);
        const service = new AccountRestoreService(
            accountRepository as any,
            new RedisFailoverValueStore(
                redis as any,
                redisFailover(redisAvailable)
            ),
            { getService } as any,
            { envelopeDecrypt: jest.fn((t: string) => `plain:${t}`) } as any
        );
        const unlink = (id: string) =>
            Object.assign(rows[id], {
                deleted: true,
                deletedAt: new Date(),
                status: 'INACTIVE',
                accessToken: '',
                config: null,
            });
        return {
            service,
            accountRepository,
            redis,
            platform,
            getService,
            unlink,
            store,
        };
    };

    const page = () => ({
        id: 'p1',
        type: 'FACEBOOK_PAGE',
        externalId: 'fb-p1',
        status: 'ACTIVE',
        accessToken: 'enc-page',
        tokenExpiresAt: new Date('2027-01-01T00:00:00Z'),
        config: { a: 1 },
        account: { id: 'l1' },
        deletedAt: null,
    });
    const login = () => ({
        id: 'l1',
        type: 'FACEBOOK_ACCOUNT',
        externalId: 'fb-l1',
        status: 'ACTIVE',
        accessToken: 'enc-login',
        deletedAt: null,
    });

    it('brings a deleted channel back with its credentials and status', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink, platform } = setup(rows);

        await service.keep(rows.p1 as any);
        unlink('p1');
        await service.restore('p1');

        expect(rows.p1).toMatchObject({
            deleted: false,
            deletedAt: null,
            status: 'ACTIVE',
            accessToken: 'enc-page',
            config: { a: 1 },
        });
        expect(rows.p1.tokenExpiresAt).toEqual(
            new Date('2027-01-01T00:00:00Z')
        );
        expect(platform.onRestore).toHaveBeenCalledWith(
            'plain:enc-page',
            'fb-p1'
        );
    });

    // #753 made the cascade live: the lazy relation must be populated or the
    // login is invisible here and Undo leaves it soft-deleted.
    it('populates the hidden login before reading it', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink, accountRepository } = setup(rows);

        await service.keep(rows.p1 as any);
        unlink('p1');
        unlink('l1');
        await service.restore('p1');

        expect(accountRepository.findOne).toHaveBeenCalledWith(
            { id: 'p1' },
            { populate: ['account'] }
        );
        expect(rows.l1.deletedAt).toBeNull();
    });

    it('also brings back the Facebook login that went with its last Page', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink } = setup(rows);

        await service.keep(rows.p1 as any);
        unlink('p1');
        unlink('l1');
        await service.restore('p1');

        expect(rows.l1).toMatchObject({
            deletedAt: null,
            accessToken: 'enc-login',
        });
    });

    it('can be used once: the kept copy is dropped on restore', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink, store } = setup(rows);

        await service.keep(rows.p1 as any);
        unlink('p1');
        await service.restore('p1');

        expect(store.has('account-restore:p1')).toBe(false);
    });

    it('refuses a channel that was not kept (undo window over)', async () => {
        const rows = { p1: page() };
        const { service, unlink } = setup(rows);
        unlink('p1');

        await expect(service.restore('p1')).rejects.toMatchObject({
            response: { message: 'account.error.restoreExpired' },
        });
    });

    it('refuses a channel that is linked again', async () => {
        const rows = { p1: page(), l1: login() };
        const { service } = setup(rows);

        await service.keep(rows.p1 as any);

        await expect(service.restore('p1')).rejects.toMatchObject({
            response: { message: 'account.error.restoreExpired' },
        });
    });

    it('reports a channel that no longer exists', async () => {
        const { service } = setup({});

        await expect(service.restore('gone')).rejects.toMatchObject({
            response: { message: 'account.error.notFound' },
        });
    });

    it('keeps the copy in memory while Redis is failing, so undo still works on this instance', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink, redis } = setup(rows, false);

        await service.keep(rows.p1 as any);
        unlink('p1');

        expect(redis.client.set).not.toHaveBeenCalled();
        await expect(service.restore('p1')).resolves.toBeDefined();
        expect(rows.p1.deletedAt).toBeNull();
    });

    it('still restores when the platform relink fails', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink, platform } = setup(rows);
        platform.onRestore.mockRejectedValue(new Error('telegram down'));

        await service.keep(rows.p1 as any);
        unlink('p1');

        await expect(service.restore('p1')).resolves.toBeDefined();
        expect(rows.p1.deletedAt).toBeNull();
    });

    it('refuses a channel another workspace connected since', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink } = setup(rows);

        await service.keep(rows.p1 as any);
        unlink('p1');
        // What connecting it elsewhere does to the old row.
        rows.p1.externalId = 'deleted-p1';

        await expect(service.restore('p1')).rejects.toMatchObject({
            response: { message: 'account.error.restoreExpired' },
        });
        expect(rows.p1.deletedAt).not.toBeNull();
    });

    it('restores quietly when the platform has no OAuth service', async () => {
        const rows = { p1: page(), l1: login() };
        const { service, unlink, getService } = setup(rows);
        getService.mockImplementation(() => {
            throw new Error('Unsupported OAuth platform');
        });
        const warn = jest.spyOn((service as any).logger, 'warn');

        await service.keep(rows.p1 as any);
        unlink('p1');
        await service.restore('p1');

        expect(rows.p1.deletedAt).toBeNull();
        expect(warn).not.toHaveBeenCalled();
    });
});
