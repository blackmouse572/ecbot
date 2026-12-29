import { ConflictException } from '@nestjs/common';
import { AccountController } from '../../../../src/modules/account/controllers/account.controller';
import {
    ENUM_ACCOUNT_STATUS,
    ENUM_ACCOUNT_TYPE,
} from '../../../../src/modules/account/enums/account.enum';
import { AccountService } from '../../../../src/modules/account/services/account.service';
import { UserEntity } from '../../../../src/modules/user/repository/entities/user.entity';

/** Builds a stub object whose every listed method is a jest.fn(). */
function stub<K extends string>(...methods: K[]): Record<K, jest.Mock> {
    return Object.fromEntries(methods.map(m => [m, jest.fn()])) as Record<
        K,
        jest.Mock
    >;
}

const accountService = stub(
    'findAll',
    'getTotal',
    'findOneByIdOrSlug',
    'findOne',
    'mapList',
    'mapDetail',
    'findHistoryImports',
    'findHistoryImport',
    'syncAccount',
    'deleteSyncAccount',
    'unlinkAccount',
    'unlinkAccounts',
    'findAccountsNotBelongingToAnyChatbot',
    'setRepliesPaused'
);
const provisionService = stub(
    'provisionApiChannel',
    'rotateApiChannelSecret',
    'provisionWebsiteWidget'
);
const activityService = stub('createByUser', 'createByUserWithWorkspace');
const telegramChannelService = stub('choose');
const paginationService = stub('totalPage');
const channelQuotaService = stub('getQuota');

// The controller holds no state, so one instance serves every case.
const controller = new AccountController(
    accountService as any,
    provisionService as any,
    activityService as any,
    paginationService as any,
    telegramChannelService as any,
    channelQuotaService as any,
    {} as any
);

const WORKSPACE_ID = 'workspace-id-1';
const workspace = { id: WORKSPACE_ID } as any;
const currentUser = { id: 'user-id-1', name: 'Test User' } as UserEntity;

describe('AccountController (workspace-scoped)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        accountService.findAll.mockResolvedValue([]);
        // The real batch loop over the stubbed single unlink.
        accountService.unlinkAccounts.mockImplementation((...args: any[]) =>
            AccountService.prototype.unlinkAccounts.call(
                accountService,
                ...(args as [any, any, any, any])
            )
        );
    });

    describe('batchDeleteSync', () => {
        // Unlinking the last Page also removes its hidden Facebook login, so
        // a batch that names both must not report the login as not found.
        it('counts a login already removed with its last Page as succeeded', async () => {
            accountService.unlinkAccount.mockImplementation(async id =>
                id === 'page-1' ? ['page-1', 'fb-login-1'] : []
            );

            const { data } = await controller.batchDeleteSync(
                workspace,
                { ids: ['page-1', 'fb-login-1'] },
                currentUser
            );

            expect(data).toEqual({
                succeeded: ['page-1', 'fb-login-1'],
                failed: [],
            });
            expect(accountService.unlinkAccount).toHaveBeenCalledTimes(1);
        });

        it('reports an unknown id as failed', async () => {
            accountService.unlinkAccount.mockResolvedValue([]);

            const { data } = await controller.batchDeleteSync(
                workspace,
                { ids: ['missing'] },
                currentUser
            );

            expect(data.succeeded).toEqual([]);
            expect(data.failed.map(f => f.id)).toEqual(['missing']);
        });

        it('records who unlinked each channel and logs one activity per success', async () => {
            accountService.findAll.mockResolvedValue([
                {
                    id: 'page-1',
                    name: 'Acme Page',
                    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                },
            ]);
            accountService.unlinkAccount.mockResolvedValue(['page-1']);

            await controller.batchDeleteSync(
                workspace,
                { ids: ['page-1'] },
                currentUser
            );

            expect(accountService.unlinkAccount).toHaveBeenCalledWith(
                'page-1',
                WORKSPACE_ID,
                currentUser.id
            );
            expect(
                activityService.createByUserWithWorkspace
            ).toHaveBeenCalledWith(
                currentUser,
                workspace,
                expect.objectContaining({
                    metadata: {
                        id: 'page-1',
                        name: 'Acme Page',
                        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    },
                })
            );
        });
    });

    describe('deleteSync', () => {
        it('records who unlinked the channel and logs the activity', async () => {
            accountService.findAll.mockResolvedValue([
                {
                    id: 'page-1',
                    name: 'Acme Page',
                    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                },
            ]);
            accountService.unlinkAccount.mockResolvedValue(['page-1']);

            await controller.deleteSync(workspace, 'page-1', currentUser);

            expect(accountService.unlinkAccount).toHaveBeenCalledWith(
                'page-1',
                WORKSPACE_ID,
                currentUser.id
            );
            expect(
                activityService.createByUserWithWorkspace
            ).toHaveBeenCalledWith(
                currentUser,
                workspace,
                expect.objectContaining({
                    action: 'delete',
                    subject: 'ACCOUNT',
                    metadata: {
                        id: 'page-1',
                        name: 'Acme Page',
                        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    },
                })
            );
        });

        it('logs nothing when the channel was not there', async () => {
            accountService.unlinkAccount.mockResolvedValue([]);

            await expect(
                controller.deleteSync(workspace, 'missing', currentUser)
            ).resolves.toBe(false);

            expect(
                activityService.createByUserWithWorkspace
            ).not.toHaveBeenCalled();
        });
    });

    // Unlinking a login's last Page removes the login too (#753); the feed
    // shows that removal as well.
    describe('login removed with its last Page', () => {
        const page = {
            id: 'page-1',
            name: 'Acme Page',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        };
        const login = {
            id: 'fb-login-1',
            name: 'Jane Doe',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
        };
        const loggedMetadata = () =>
            activityService.createByUserWithWorkspace.mock.calls.map(
                ([, , { metadata }]) => metadata
            );

        beforeEach(() => {
            accountService.unlinkAccount.mockResolvedValue([
                'page-1',
                'fb-login-1',
            ]);
            accountService.findAll.mockResolvedValue([page, login]);
        });

        it('logs both on a single delete', async () => {
            await controller.deleteSync(workspace, 'page-1', currentUser);

            expect(accountService.findAll).toHaveBeenCalledWith({
                id: { $in: ['page-1', 'fb-login-1'] },
                workspace: WORKSPACE_ID,
            });
            expect(loggedMetadata()).toEqual([page, login]);
        });

        it('logs both on a batch delete', async () => {
            await controller.batchDeleteSync(
                workspace,
                { ids: ['page-1'] },
                currentUser
            );

            expect(loggedMetadata()).toEqual([page, login]);
        });

        it('still reports success when the activity row fails', async () => {
            activityService.createByUserWithWorkspace.mockRejectedValue(
                new Error('db down')
            );

            const { data } = await controller.batchDeleteSync(
                workspace,
                { ids: ['page-1'] },
                currentUser
            );

            expect(data?.succeeded).toEqual(['page-1']);
            await expect(
                controller.deleteSync(workspace, 'page-1', currentUser)
            ).resolves.toBe(true);
        });
    });

    describe('link - OAuth account connect', () => {
        const linkUser = { id: 'user-id-1', name: 'Test User' } as UserEntity;

        const mockLinkedAccount = {
            id: 'account-id-linked',
            deleted: false,
            createdAt: new Date('2026-01-01'),
            updatedAt: new Date('2026-01-01'),
            link: 'https://example.com/profile',
            name: 'Linked Account',
            slug: 'linked-account',
            avatar: 'https://example.com/avatar.jpg',
            status: ENUM_ACCOUNT_STATUS.ACTIVE,
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            workspace: { id: WORKSPACE_ID },
            pages: [],
            cookies: [],
            proxies: [],
        };

        const LINKABLE_PLATFORMS = [
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            ENUM_ACCOUNT_TYPE.TIKTOK_SHOP,
            ENUM_ACCOUNT_TYPE.SHOPEE_SHOP,
        ];

        it.each(LINKABLE_PLATFORMS)(
            'routes %s to syncAccount with code, platform, workspaceId, and userId',
            async platform => {
                const dto = { code: 'auth-code', platform };
                accountService.syncAccount.mockResolvedValue({
                    ...mockLinkedAccount,
                    type: platform,
                });

                await controller.link(WORKSPACE_ID, dto, linkUser);

                expect(accountService.syncAccount).toHaveBeenCalledWith(
                    'auth-code',
                    platform,
                    WORKSPACE_ID,
                    linkUser.id,
                    linkUser.id
                );
            }
        );

        it('maps syncAccount result to AccountLinkResponseDto', async () => {
            const dto = {
                code: 'auth-code',
                platform: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
            };
            accountService.syncAccount.mockResolvedValue({
                ...mockLinkedAccount,
                type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
                pages: [],
                cookies: [{}],
                proxies: [{}, {}],
            });

            const result = await controller.link(WORKSPACE_ID, dto, linkUser);

            expect(result).toStrictEqual({
                data: expect.objectContaining({
                    id: 'account-id-linked',
                    name: 'Linked Account',
                    slug: 'linked-account',
                    status: ENUM_ACCOUNT_STATUS.ACTIVE,
                    type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
                    workspace: WORKSPACE_ID,
                    pages: [],
                    totalCookies: 1,
                    totalProxies: 2,
                }),
            });
        });

        it('upserts existing account when re-linking the same platform', async () => {
            const dto = {
                code: 'new-auth-code',
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            };
            // syncAccount handles upsert internally — controller just passes through
            accountService.syncAccount.mockResolvedValue({
                ...mockLinkedAccount,
                name: 'Updated Name',
                avatar: 'https://example.com/new-avatar.jpg',
            });

            const result = await controller.link(WORKSPACE_ID, dto, linkUser);

            expect(accountService.syncAccount).toHaveBeenCalledTimes(1);
            expect(result.data).toMatchObject({ name: 'Updated Name' });
        });

        it('propagates errors from syncAccount for any platform', async () => {
            const dto = {
                code: 'auth-code',
                platform: ENUM_ACCOUNT_TYPE.SHOPEE_SHOP,
            };
            accountService.syncAccount.mockRejectedValue(
                new Error('OAuth exchange failed')
            );

            await expect(
                controller.link(WORKSPACE_ID, dto, linkUser)
            ).rejects.toThrow('OAuth exchange failed');
        });
    });

    describe('list', () => {
        const pagination = {
            _search: {},
            _limit: 20,
            _offset: 0,
            _order: {},
        } as any;

        beforeEach(() => {
            accountService.findAll.mockResolvedValue([]);
            accountService.getTotal.mockResolvedValue(0);
            accountService.mapList.mockReturnValue([]);
            paginationService.totalPage.mockReturnValue(1);
        });

        // Regression test: deleteSyncAccount soft-deletes accounts that
        // still have conversation history, so the list query must exclude
        // deletedAt rows or a "deleted" account keeps showing up as linked.
        it('excludes soft-deleted accounts from the workspace list', async () => {
            await controller.list(workspace, pagination, {});

            expect(accountService.findAll).toHaveBeenCalledWith(
                expect.objectContaining({
                    workspace: workspace.id,
                    deletedAt: null,
                }),
                expect.anything()
            );
            expect(accountService.getTotal).toHaveBeenCalledWith(
                expect.objectContaining({ deletedAt: null })
            );
        });

        it('populates the chatbot relation so rows can name their agent', async () => {
            await controller.list(workspace, pagination, {});

            expect(accountService.findAll).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    populate: expect.arrayContaining(['chatbot']),
                })
            );
        });
        it("hands each row's old-message import to the mapper", async () => {
            const accounts = [{ id: 'acc-1' }, { id: 'acc-2' }];
            const imports = new Map([['acc-1', { status: 'RUNNING' }]]);
            accountService.findAll.mockResolvedValue(accounts);
            accountService.findHistoryImports.mockResolvedValue(imports);

            await controller.list(workspace, pagination, {});

            expect(accountService.findHistoryImports).toHaveBeenCalledWith([
                'acc-1',
                'acc-2',
            ]);
            expect(accountService.mapList).toHaveBeenCalledWith(
                accounts,
                imports
            );
        });
    });

    describe('getChannelQuota', () => {
        it("returns the workspace's channels against its plan", async () => {
            channelQuotaService.getQuota.mockResolvedValue({
                used: 2,
                limit: 2,
            });

            await expect(
                controller.getChannelQuota(workspace)
            ).resolves.toEqual({ data: { used: 2, limit: 2 } });
            expect(channelQuotaService.getQuota).toHaveBeenCalledWith(
                WORKSPACE_ID
            );
        });
    });

    describe('getDetail', () => {
        it("includes the channel's old-message import", async () => {
            const account = { id: 'account-1' };
            const historyImport = { status: 'DONE' };
            accountService.findOneByIdOrSlug.mockResolvedValue(account);
            accountService.findHistoryImport.mockResolvedValue(historyImport);

            await controller.getDetail(workspace, 'account-1');

            expect(accountService.mapDetail).toHaveBeenCalledWith(
                account,
                historyImport
            );
        });

        // S-9: a workspace user must not be able to read another workspace's
        // account by id — the lookup must be scoped to the caller's workspace.
        it('looks the account up scoped to the current workspace', async () => {
            accountService.findOneByIdOrSlug.mockResolvedValue({
                id: 'account-1',
            });
            accountService.mapDetail.mockReturnValue({ id: 'account-1' });

            await controller.getDetail(workspace, 'account-1');

            expect(accountService.findOneByIdOrSlug).toHaveBeenCalledWith(
                'account-1',
                expect.objectContaining({
                    populate: ['createdBy', 'updatedBy'],
                }),
                workspace.id
            );
        });

        it('404s when the service finds nothing (e.g. the account belongs to another workspace)', async () => {
            accountService.findOneByIdOrSlug.mockResolvedValue(null);

            await expect(
                controller.getDetail(workspace, 'account-1')
            ).rejects.toThrow(ConflictException);
        });
    });

    describe('chooseTelegramPostChat', () => {
        const user = { id: 'user-1' } as UserEntity;

        it('sets the channel on a bot of this workspace and returns its detail', async () => {
            const bot = { id: 'bot-1', type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT };
            accountService.findOne.mockResolvedValue(bot);
            telegramChannelService.choose.mockResolvedValue(bot);
            accountService.mapDetail.mockReturnValue({ id: 'bot-1' });

            const { data } = await controller.chooseTelegramPostChat(
                workspace,
                'bot-1',
                { chatId: '-1001' },
                user
            );

            expect(accountService.findOne).toHaveBeenCalledWith({
                id: 'bot-1',
                workspace: WORKSPACE_ID,
                type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            });
            expect(telegramChannelService.choose).toHaveBeenCalledWith(
                bot,
                '-1001',
                'user-1'
            );
            expect(data).toEqual({ id: 'bot-1' });
            expect(activityService.createByUser).toHaveBeenCalledWith(user, {
                action: 'update',
                subject: 'ACCOUNT',
                metadata: {
                    accountId: 'bot-1',
                    updated: 'telegramPostChat',
                    chatId: '-1001',
                },
            });
        });

        it('refuses an account that is not a Telegram bot of this workspace', async () => {
            accountService.findOne.mockResolvedValue(null);

            await expect(
                controller.chooseTelegramPostChat(
                    workspace,
                    'other',
                    { chatId: '-1001' },
                    user
                )
            ).rejects.toThrow('account.error.notFound');
            expect(telegramChannelService.choose).not.toHaveBeenCalled();
        });
    });

    describe('updateRepliesPaused', () => {
        const user = { id: 'user-1' } as UserEntity;

        it('pauses replies on a channel of this workspace and returns its detail', async () => {
            const page = {
                id: 'page-1',
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            };
            accountService.findOne.mockResolvedValue(page);
            accountService.setRepliesPaused.mockResolvedValue({
                ...page,
                repliesPaused: true,
            });
            accountService.findHistoryImport.mockResolvedValue(null);
            accountService.mapDetail.mockReturnValue({
                id: 'page-1',
                repliesPaused: true,
            });

            const { data } = await controller.updateRepliesPaused(
                workspace,
                'page-1',
                { repliesPaused: true },
                user
            );

            expect(accountService.findOne).toHaveBeenCalledWith({
                id: 'page-1',
                workspace: WORKSPACE_ID,
                deletedAt: null,
            });
            expect(accountService.setRepliesPaused).toHaveBeenCalledWith(
                page,
                true,
                'user-1'
            );
            expect(data).toEqual({ id: 'page-1', repliesPaused: true });
            expect(activityService.createByUser).toHaveBeenCalledWith(user, {
                action: 'update',
                subject: 'ACCOUNT',
                metadata: {
                    accountId: 'page-1',
                    updated: 'repliesPaused',
                    repliesPaused: true,
                },
            });
        });

        it('refuses a channel of another workspace', async () => {
            accountService.findOne.mockResolvedValue(null);

            await expect(
                controller.updateRepliesPaused(
                    workspace,
                    'other',
                    { repliesPaused: true },
                    user
                )
            ).rejects.toThrow('account.error.notFound');
            expect(accountService.setRepliesPaused).not.toHaveBeenCalled();
        });
    });
});
