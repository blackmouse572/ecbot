import { AccountAdminController } from 'src/modules/account/controllers/account.admin.controller';
import { AccountService } from 'src/modules/account/services/account.service';

describe('AccountAdminController', () => {
    // The admin account page shows who linked the account and who last
    // changed it, and repositories no longer join those users by default.
    it('loads the audit users for the account detail', async () => {
        const accountService = {
            findOneByIdOrSlug: jest.fn().mockResolvedValue({ id: 'a1' }),
            mapDetail: jest.fn(),
        };
        const controller = new AccountAdminController(
            {} as any,
            accountService as any,
            {} as any,
            {} as any
        );

        await controller.get('a1');

        expect(accountService.findOneByIdOrSlug).toHaveBeenCalledWith('a1', {
            populate: ['createdBy', 'updatedBy'],
        });
    });

    it('returns only the public fields of the audit users', async () => {
        const user = {
            id: 'u1',
            name: 'Ada',
            email: 'ada@example.com',
            password: 'argon2-hash',
            salt: 'salt',
            mfaSecret: 'secret',
        };
        const account = { id: 'a1', createdBy: user, updatedBy: user };
        const accountService = {
            findOneByIdOrSlug: jest.fn().mockResolvedValue(account),
            mapDetail: jest.fn(AccountService.prototype.mapDetail),
        };
        const controller = new AccountAdminController(
            {} as any,
            accountService as any,
            {} as any,
            {} as any
        );

        const { data } = await controller.get('a1');

        // One narrowing contract for this DTO: the workspace route's.
        expect(accountService.mapDetail).toHaveBeenCalledWith(account);

        for (const by of [data!.createdBy, data!.updatedBy]) {
            expect(by).toMatchObject({ id: 'u1', name: 'Ada' });
            expect(by).not.toHaveProperty('password');
            expect(by).not.toHaveProperty('salt');
            expect(by).not.toHaveProperty('mfaSecret');
        }
    });
});

describe('AccountAdminController list', () => {
    it('leaves out deleted channels', async () => {
        const accountService = {
            findAll: jest.fn().mockResolvedValue([]),
            getTotal: jest.fn().mockResolvedValue(0),
            mapList: jest.fn().mockReturnValue([]),
        };
        const controller = new AccountAdminController(
            { totalPage: jest.fn() } as any,
            accountService as any,
            {} as any,
            {} as any
        );

        await controller.list(
            { _search: {}, _limit: 20, _offset: 0, _order: {} } as any,
            { workspace: 'w1' } as any
        );

        expect(accountService.findAll.mock.calls[0][0]).toMatchObject({
            workspace: 'w1',
            deletedAt: null,
        });
        expect(accountService.getTotal.mock.calls[0][0]).toMatchObject({
            deletedAt: null,
        });
    });
});

describe('AccountAdminController batch actions', () => {
    const user = { id: 'admin-1' } as any;

    const setup = (accounts: Record<string, any>) => {
        const accountService = {
            findOneByIdOrSlug: jest.fn(async (id: string) => accounts[id]),
            updateStatus: jest.fn(async (account: any, { status }: any) => {
                account.status = status;
                return account;
            }),
            unlinkAccount: jest.fn(async (id: string) => [id]),
            unlinkAccounts: jest.fn(),
        };
        // The real batch loop over the stubbed single unlink.
        accountService.unlinkAccounts.mockImplementation((...args: any[]) =>
            AccountService.prototype.unlinkAccounts.call(
                accountService,
                ...(args as [any, any, any, any])
            )
        );
        const activityService = { createByUser: jest.fn() };
        const restoreService = {
            keep: jest.fn(),
            restore: jest.fn(async (id: string) => {
                if (!accounts[id]) throw new Error('account.error.notFound');
                return accounts[id];
            }),
        };
        const controller = new AccountAdminController(
            {} as any,
            accountService as any,
            restoreService as any,
            activityService as any
        );
        return { controller, accountService, activityService, restoreService };
    };

    it('sets the status of every account and reports the missing ones', async () => {
        const accounts = {
            a1: { id: 'a1', name: 'A1', status: 'ACTIVE' },
            a2: { id: 'a2', name: 'A2', status: 'ACTIVE' },
        };
        const { controller, accountService, activityService } = setup(accounts);

        const { data } = await controller.batchStatus(
            { ids: ['a1', 'a2', 'gone'], status: 'INACTIVE' as any },
            user
        );

        expect(data).toEqual({
            succeeded: ['a1', 'a2'],
            failed: [{ id: 'gone', reason: 'account.error.notFound' }],
        });
        expect(accountService.updateStatus).toHaveBeenCalledTimes(2);
        expect(activityService.createByUser).toHaveBeenCalledTimes(2);
    });

    it('counts an account already in that status as done', async () => {
        const { controller, accountService } = setup({
            a1: { id: 'a1', name: 'A1', status: 'INACTIVE' },
        });

        const { data } = await controller.batchStatus(
            { ids: ['a1'], status: 'INACTIVE' as any },
            user
        );

        expect(data?.succeeded).toEqual(['a1']);
        expect(accountService.updateStatus).not.toHaveBeenCalled();
    });

    it('unlinks each account from its own workspace', async () => {
        const { controller, accountService, activityService } = setup({
            a1: { id: 'a1', name: 'A1', workspace: { id: 'w1' } },
            a2: { id: 'a2', name: 'A2', workspace: { id: 'w2' } },
        });

        const { data } = await controller.batchDelete(
            { ids: ['a1', 'a2', 'gone'] },
            user
        );

        expect(accountService.unlinkAccount).toHaveBeenCalledWith(
            'a1',
            'w1',
            'admin-1'
        );
        expect(accountService.unlinkAccount).toHaveBeenCalledWith(
            'a2',
            'w2',
            'admin-1'
        );
        expect(data).toEqual({
            succeeded: ['a1', 'a2'],
            failed: [{ id: 'gone', reason: 'account.error.notFound' }],
        });
        expect(activityService.createByUser).toHaveBeenCalledTimes(2);
    });

    it('reports a channel the unlink did not find as failed', async () => {
        const { controller, accountService, activityService } = setup({
            a1: { id: 'a1', name: 'A1', workspace: { id: 'w1' } },
        });
        accountService.unlinkAccount.mockResolvedValueOnce([]);

        const { data } = await controller.batchDelete({ ids: ['a1'] }, user);

        expect(data).toEqual({
            succeeded: [],
            failed: [{ id: 'a1', reason: 'account.error.notFound' }],
        });
        expect(activityService.createByUser).not.toHaveBeenCalled();
    });

    it('refuses a Facebook login row and leaves it linked', async () => {
        const { controller, accountService } = setup({
            login: {
                id: 'login',
                name: 'Login',
                type: 'FACEBOOK_ACCOUNT',
                workspace: { id: 'w1' },
            },
            page: { id: 'page', name: 'Page', workspace: { id: 'w1' } },
        });

        const { data } = await controller.batchDelete(
            { ids: ['login', 'page'] },
            user
        );

        expect(data).toEqual({
            succeeded: ['page'],
            failed: [
                { id: 'login', reason: 'account.error.loginNotDeletable' },
            ],
        });
        expect(accountService.unlinkAccount).toHaveBeenCalledTimes(1);
        expect(accountService.unlinkAccount).toHaveBeenCalledWith(
            'page',
            'w1',
            'admin-1'
        );
    });

    it('treats a login already removed with its last Page as done', async () => {
        const { controller, accountService } = setup({
            page: { id: 'page', name: 'Page', workspace: { id: 'w1' } },
            login: {
                id: 'login',
                name: 'Login',
                type: 'FACEBOOK_ACCOUNT',
                workspace: { id: 'w1' },
            },
        });
        accountService.unlinkAccount.mockResolvedValueOnce(['page', 'login']);

        // The login comes first, but Pages are unlinked before logins.
        const { data } = await controller.batchDelete(
            { ids: ['login', 'page'] },
            user
        );

        expect(data?.succeeded).toEqual(['page', 'login']);
        expect(accountService.unlinkAccount).toHaveBeenCalledTimes(1);
    });

    it('logs the login removed with its last Page too', async () => {
        const login = {
            id: 'login',
            name: 'Login',
            type: 'FACEBOOK_ACCOUNT',
            workspace: { id: 'w1' },
        };
        const { controller, accountService, activityService } = setup({
            page: {
                id: 'page',
                name: 'Page',
                workspace: { id: 'w1' },
                account: login,
            },
        });
        accountService.unlinkAccount.mockResolvedValueOnce(['page', 'login']);

        await controller.batchDelete({ ids: ['page'] }, user);

        expect(
            activityService.createByUser.mock.calls.map(
                ([, { metadata }]) => metadata
            )
        ).toEqual([
            { id: 'page', name: 'Page' },
            { id: 'login', name: 'Login' },
        ]);
    });

    it('keeps each deleted channel for undo before unlinking it', async () => {
        const page = {
            id: 'p1',
            name: 'P1',
            type: 'FACEBOOK_PAGE',
            workspace: { id: 'w1' },
        };
        const { controller, accountService, restoreService } = setup({
            p1: page,
        });

        await controller.batchDelete({ ids: ['p1'] }, user);

        expect(restoreService.keep).toHaveBeenCalledWith(page);
        expect(restoreService.keep.mock.invocationCallOrder[0]).toBeLessThan(
            accountService.unlinkAccount.mock.invocationCallOrder[0]
        );
    });

    it('restores every channel it can and logs each one', async () => {
        const { controller, activityService } = setup({
            p1: { id: 'p1', name: 'P1' },
        });

        const { data } = await controller.batchRestore(
            { ids: ['p1', 'gone'] },
            user
        );

        expect(data!.succeeded).toEqual(['p1']);
        expect(data!.failed.map(f => f.id)).toEqual(['gone']);
        expect(activityService.createByUser).toHaveBeenCalledTimes(1);
    });
});
