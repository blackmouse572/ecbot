import {
    ConflictException,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { AccountService } from '../../../../src/modules/account/services/account.service';
import { AccountChannelSlots } from '../../../../src/modules/account/utils/account-channel-slots.util';
import { AccountEntity } from '../../../../src/modules/account/repository/entities/account.entity';
import {
    ENUM_ACCOUNT_SKIP_REASON,
    ENUM_ACCOUNT_TYPE,
    ENUM_ACCOUNT_STATUS,
} from '../../../../src/modules/account/enums/account.enum';

const mockOAuthResult = {
    accessToken: 'raw-access-token',
    refreshToken: 'raw-refresh-token',
    tokenExpiresAt: new Date('2026-05-01'),
    externalId: 'ext-123',
    name: 'Test User',
    avatar: 'https://example.com/avatar.png',
    link: 'https://example.com/ext-123',
};

const mockPlatformService = {
    getTokenAndProfile: jest.fn().mockResolvedValue(mockOAuthResult),
    refreshToken: jest.fn(),
};

const mockOAuthFactory = {
    getService: jest.fn().mockReturnValue(mockPlatformService),
};

const mockEncryption = {
    envelopeEncrypt: jest.fn(token => `enveloped:${token}`),
    envelopeDecrypt: jest.fn(token => token.replace('enveloped:', '')),
};

const mockUpsertedAccount = {
    id: 'account-uuid-1',
    externalId: 'ext-123',
    name: 'Test User',
    accessToken: 'enveloped:raw-access-token',
    refreshToken: 'enveloped:raw-refresh-token',
    status: ENUM_ACCOUNT_STATUS.ACTIVE,
    type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
};

const mockAccountRepository = {
    upsert: jest.fn().mockResolvedValue(mockUpsertedAccount),
    create: jest.fn(),
    findExpiringSoon: jest.fn().mockResolvedValue([]),
    save: jest.fn(),
    findOneById: jest.fn(),
    deleteMany: jest.fn(),
    delete: jest.fn(),
    find: jest.fn(),
    getTotal: jest.fn(),
    findOne: jest.fn(),
    updateManyRaw: jest.fn().mockResolvedValue(0),
    updateRaw: jest.fn().mockResolvedValue(1),
    existsInWorkspace: jest.fn().mockResolvedValue(false),
    isWorkspaceUser: jest.fn().mockResolvedValue(true),
};

const mockFacebookWebhookService = {
    registerWebhook: jest.fn().mockResolvedValue(true),
    subscribePageWebhook: jest.fn().mockResolvedValue(true),
};

const mockFacebookPageService = {
    getPages: jest.fn().mockResolvedValue([]),
};

const mockTem = {
    find: jest.fn().mockResolvedValue([]),
    nativeDelete: jest.fn().mockResolvedValue(0),
    nativeUpdate: jest.fn().mockResolvedValue(0),
};

const mockS3 = {
    deleteDir: jest.fn().mockResolvedValue(undefined),
};

const mockConversationRepository = {
    deleteByAccount: jest.fn().mockResolvedValue([]),
};

const mockEm = {
    getReference: jest.fn().mockReturnValue({ id: 'workspace-uuid-1' }),
    find: jest.fn().mockResolvedValue([]),
    nativeUpdate: jest.fn().mockResolvedValue(0),
    nativeDelete: jest.fn().mockResolvedValue(0),
    transactional: jest.fn((cb: (tem: typeof mockTem) => unknown) =>
        cb(mockTem)
    ),
};

const full = new UnprocessableEntityException('full');
// Real slots over a stubbed count, so the hand-out rules are exercised.
let channelLimit: number | null = null;
const mockChannelQuota = {
    withSlots: jest.fn(async (_ws: string, work: (slots: any) => any) =>
        work(
            new AccountChannelSlots(
                0,
                channelLimit,
                externalId =>
                    mockAccountRepository.existsInWorkspace(externalId),
                () => {
                    throw full;
                }
            )
        )
    ),
};

function buildService() {
    return new AccountService(
        mockEm as any,
        mockAccountRepository as any,
        mockFacebookPageService as any,
        mockFacebookWebhookService as any,
        {} as any,
        mockOAuthFactory as any,
        mockEncryption as any,
        {
            findByAccounts: jest.fn(async () => []),
            findByAccount: jest.fn(async () => null),
        } as any,
        mockS3 as any,
        mockConversationRepository as any,
        mockChannelQuota as any
    );
}

describe('AccountService - syncAccount', () => {
    let service: AccountService;

    beforeEach(() => {
        jest.clearAllMocks();
        mockPlatformService.getTokenAndProfile.mockResolvedValue(
            mockOAuthResult
        );
        mockAccountRepository.upsert.mockResolvedValue(mockUpsertedAccount);
        mockAccountRepository.findOne.mockResolvedValue(null);
        mockAccountRepository.existsInWorkspace.mockResolvedValue(false);
        mockAccountRepository.isWorkspaceUser.mockResolvedValue(true);
        channelLimit = null;
        mockOAuthFactory.getService.mockReturnValue(mockPlatformService);
        service = buildService();
    });

    describe('plan channel limit', () => {
        it('refuses a new channel when the plan has none left', async () => {
            channelLimit = 0;

            await expect(
                service.syncAccount(
                    'code',
                    ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
                    'ws-1',
                    'user-1'
                )
            ).rejects.toBe(full);
            expect(mockAccountRepository.upsert).not.toHaveBeenCalled();
        });

        it('re-links a channel already connected here even when the plan is full', async () => {
            channelLimit = 0;
            mockAccountRepository.existsInWorkspace.mockResolvedValue(true);

            await service.syncAccount(
                'code',
                ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
                'ws-1',
                'user-1'
            );

            expect(mockAccountRepository.upsert).toHaveBeenCalledTimes(1);
        });

        it('connects Facebook Pages up to the free channels and reports the rest', async () => {
            channelLimit = 1;
            mockFacebookPageService.getPages.mockResolvedValueOnce([
                { id: 'page-1', name: 'One', access_token: 'pt-1' },
                { id: 'page-2', name: 'Two', access_token: 'pt-2' },
            ]);

            const result = await service.syncAccount(
                'code',
                ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                'ws-1',
                'user-1'
            );

            const upserted = mockAccountRepository.upsert.mock.calls.map(
                c => c[0].externalId
            );
            // The personal login takes no channel.
            expect(upserted).toEqual(['ext-123', 'page-1']);
            expect(result.skippedPages).toEqual([
                {
                    externalId: 'page-2',
                    name: 'Two',
                    avatar: undefined,
                    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    reason: ENUM_ACCOUNT_SKIP_REASON.PLAN_LIMIT,
                },
            ]);
        });

        it('keeps a Page already connected here without spending a channel', async () => {
            channelLimit = 0;
            mockFacebookPageService.getPages.mockResolvedValueOnce([
                { id: 'page-1', name: 'One', access_token: 'pt-1' },
            ]);
            mockAccountRepository.existsInWorkspace.mockImplementation(
                async (externalId: string) => externalId === 'page-1'
            );

            const result = await service.syncAccount(
                'code',
                ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                'ws-1',
                'user-1'
            );

            expect(
                mockAccountRepository.upsert.mock.calls.map(
                    c => c[0].externalId
                )
            ).toContain('page-1');
            expect(result.skippedPages).toEqual([]);
        });

        it('skips additional accounts from the same login once the plan is full', async () => {
            channelLimit = 1;
            mockPlatformService.getTokenAndProfile.mockResolvedValueOnce({
                ...mockOAuthResult,
                additionalAccounts: [
                    { accessToken: 't', externalId: 'ext-456', name: 'Second' },
                ],
            });

            const result = await service.syncAccount(
                'code',
                ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
                'ws-1',
                'user-1'
            );

            expect(mockAccountRepository.upsert).toHaveBeenCalledTimes(1);
            expect(result.skippedPages).toEqual([
                expect.objectContaining({
                    externalId: 'ext-456',
                    type: ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
                    reason: ENUM_ACCOUNT_SKIP_REASON.PLAN_LIMIT,
                }),
            ]);
        });
    });

    it('calls getTokenAndProfile with the authorization code', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(mockPlatformService.getTokenAndProfile).toHaveBeenCalledWith(
            'auth-code'
        );
    });

    it('selects the platform service based on the platform argument', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.TIKTOK_SHOP,
            'ws-1',
            'user-1'
        );

        expect(mockOAuthFactory.getService).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.TIKTOK_SHOP
        );
    });

    it('encrypts the access token before persisting', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const upsertCall = mockAccountRepository.upsert.mock.calls[0][0];
        expect(upsertCall.accessToken).toBe('enveloped:raw-access-token');
    });

    it('encrypts the refresh token before persisting', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const upsertCall = mockAccountRepository.upsert.mock.calls[0][0];
        expect(upsertCall.refreshToken).toBe('enveloped:raw-refresh-token');
    });

    it('persists tokenExpiresAt on the account', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.SHOPEE_SHOP,
            'ws-1',
            'user-1'
        );

        const upsertCall = mockAccountRepository.upsert.mock.calls[0][0];
        expect(upsertCall.tokenExpiresAt).toEqual(
            mockOAuthResult.tokenExpiresAt
        );
    });

    it('stores an Instagram login as the INSTAGRAM_PAGE channel its adapter serves', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const upsertCall = mockAccountRepository.upsert.mock.calls[0][0];
        expect(upsertCall.type).toBe(ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE);
    });

    it('stores a Zalo OA login as the ZALO_PAGE channel its adapter serves', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const upsertCall = mockAccountRepository.upsert.mock.calls[0][0];
        expect(upsertCall.type).toBe(ENUM_ACCOUNT_TYPE.ZALO_PAGE);
    });

    it('throws NotFoundException when platform service returns no access token', async () => {
        mockPlatformService.getTokenAndProfile.mockResolvedValueOnce({
            ...mockOAuthResult,
            accessToken: null,
        });

        await expect(
            service.syncAccount(
                'bad-code',
                ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
                'ws-1',
                'user-1'
            )
        ).rejects.toThrow(NotFoundException);
    });

    it('does not call Facebook webhook services for non-Facebook platforms', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(
            mockFacebookWebhookService.registerWebhook
        ).not.toHaveBeenCalled();
        expect(mockFacebookPageService.getPages).not.toHaveBeenCalled();
    });

    it('calls Facebook webhook registration for FACEBOOK_ACCOUNT', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(mockFacebookWebhookService.registerWebhook).toHaveBeenCalled();
    });

    it('returns account with empty pages array for non-Facebook platforms', async () => {
        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(result.pages).toEqual([]);
    });

    // One WhatsApp signup can connect several numbers of the same business.
    it('links each additional account from the same login alongside the first', async () => {
        const second = {
            accessToken: 'raw-second-token',
            externalId: 'ext-456',
            name: 'Second Number',
            link: 'https://example.com/ext-456',
        };
        mockPlatformService.getTokenAndProfile.mockResolvedValueOnce({
            ...mockOAuthResult,
            additionalAccounts: [second],
        });
        const secondAccount = {
            ...mockUpsertedAccount,
            id: 'account-uuid-2',
            externalId: 'ext-456',
        };
        mockAccountRepository.upsert
            .mockResolvedValueOnce(mockUpsertedAccount)
            .mockResolvedValueOnce(secondAccount);

        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
            'ws-1',
            'user-1'
        );

        expect(mockAccountRepository.upsert).toHaveBeenCalledTimes(2);
        const secondUpsert = mockAccountRepository.upsert.mock.calls[1][0];
        expect(secondUpsert).toMatchObject({
            externalId: 'ext-456',
            name: 'Second Number',
            accessToken: 'enveloped:raw-second-token',
            type: ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
        });
        expect(result.pages.map(p => p.id)).toEqual(['account-uuid-2']);
    });

    it('stores additional accounts under the same channel type as the first', async () => {
        mockPlatformService.getTokenAndProfile.mockResolvedValueOnce({
            ...mockOAuthResult,
            additionalAccounts: [
                {
                    accessToken: 'raw-second-token',
                    externalId: 'ext-456',
                    name: 'Second OA',
                },
            ],
        });

        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const secondUpsert = mockAccountRepository.upsert.mock.calls[1][0];
        expect(secondUpsert.type).toBe(ENUM_ACCOUNT_TYPE.ZALO_PAGE);
    });

    // A sibling the user did not pick must not be pulled out of the workspace
    // it already lives in — only the number they connected moves, as on every
    // other channel.
    it('skips additional accounts already linked in another workspace', async () => {
        mockPlatformService.getTokenAndProfile.mockResolvedValueOnce({
            ...mockOAuthResult,
            additionalAccounts: [
                { accessToken: 't', externalId: 'ext-456', name: 'Elsewhere' },
            ],
        });
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.externalId === 'ext-456' && where.deletedAt === null
                ? { externalId: 'ext-456', workspace: { id: 'ws-other' } }
                : null
        );

        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
            'ws-1',
            'user-1'
        );

        expect(mockAccountRepository.upsert).toHaveBeenCalledTimes(1);
        expect(result.pages).toEqual([]);
    });

    // A Facebook login brings in every Page it manages. One Page already
    // linked in another workspace stays there, and the rest still connect.
    it('skips Facebook Pages already linked in another workspace instead of failing the link', async () => {
        mockFacebookPageService.getPages.mockResolvedValueOnce([
            { id: 'page-free', name: 'Free Page', access_token: 'pt-1' },
            { id: 'page-taken', name: 'Taken Page', access_token: 'pt-2' },
        ]);
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.externalId === 'page-taken' && where.deletedAt === null
                ? {
                      externalId: 'page-taken',
                      workspace: {
                          id: 'ws-other',
                          name: 'Other Shop',
                      },
                  }
                : null
        );

        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const upserted = mockAccountRepository.upsert.mock.calls.map(
            c => c[0].externalId
        );
        expect(upserted).toContain('page-free');
        expect(upserted).not.toContain('page-taken');
        // Returned so the connect dialog can name the workspace that has it.
        expect(result.skippedPages).toEqual([
            {
                externalId: 'page-taken',
                name: 'Taken Page',
                avatar: undefined,
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                workspace: { name: 'Other Shop' },
            },
        ]);
    });

    it('does not name the workspace that has a Page to someone outside it', async () => {
        mockFacebookPageService.getPages.mockResolvedValueOnce([
            { id: 'page-taken', name: 'Taken Page', access_token: 'pt-2' },
        ]);
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.externalId === 'page-taken' && where.deletedAt === null
                ? {
                      externalId: 'page-taken',
                      workspace: { id: 'ws-other', name: 'Other Shop' },
                  }
                : null
        );
        mockAccountRepository.isWorkspaceUser.mockResolvedValue(false);

        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(result.skippedPages?.[0].workspace).toBeUndefined();
    });

    it('subscribes the webhook only for the Pages it is given', async () => {
        const picked = [
            { id: 'page-1', name: 'One', access_token: 'pt-1' },
        ] as any[];

        await service.linkExchanged(
            mockOAuthResult,
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            picked,
            'ws-1',
            'user-1'
        );

        expect(
            mockFacebookWebhookService.subscribePageWebhook
        ).toHaveBeenCalledWith(picked, expect.anything());
        expect(mockFacebookPageService.getPages).not.toHaveBeenCalled();
    });

    // The login itself belongs to another workspace, but the free Pages it
    // manages can still connect here. The login and taken Pages are reported
    // instead of failing the whole request with a 409.
    it('links free Pages when the Facebook login belongs to another workspace', async () => {
        mockFacebookPageService.getPages.mockResolvedValueOnce([
            { id: 'page-free', name: 'Free Page', access_token: 'pt-1' },
            { id: 'page-taken', name: 'Taken Page', access_token: 'pt-2' },
        ]);
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.deletedAt === null &&
            (where.externalId === 'ext-123' ||
                where.externalId === 'page-taken')
                ? {
                      externalId: where.externalId,
                      workspace: { id: 'ws-other', name: 'Other Shop' },
                  }
                : null
        );
        mockAccountRepository.upsert.mockImplementation(async data => ({
            ...mockUpsertedAccount,
            ...data,
            id:
                data.externalId === 'page-free'
                    ? 'page-uuid-free'
                    : 'account-uuid-1',
        }));

        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        const upserted = mockAccountRepository.upsert.mock.calls.map(c => c[0]);
        // The login row cannot be recreated here, so the free Page links
        // without a parent instead of being blocked. The key must be absent
        // (not undefined): the upsert's Object.assign would otherwise clear a
        // parent a Page already has in this workspace.
        expect(upserted.map(d => d.externalId)).toEqual(['page-free']);
        expect(upserted[0]).not.toHaveProperty('account');
        // No stored login row here, so the response does not invent an id.
        expect(result.id).toBe('');
        expect(result.pages.map((p: any) => p.externalId)).toEqual([
            'page-free',
        ]);
        expect(result.skippedPages).toEqual([
            {
                externalId: 'ext-123',
                name: 'Test User',
                avatar: 'https://example.com/avatar.png',
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                workspace: { name: 'Other Shop' },
            },
            {
                externalId: 'page-taken',
                name: 'Taken Page',
                avatar: undefined,
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                workspace: { name: 'Other Shop' },
            },
        ]);
    });

    // The graceful path is Facebook-only: another platform's login has no
    // Pages to salvage, so its conflict still fails the request.
    it('keeps the conflict for a non-Facebook login owned by another workspace', async () => {
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.externalId === 'ext-123' && where.deletedAt === null
                ? {
                      externalId: 'ext-123',
                      workspace: { id: 'ws-other', name: 'Other Shop' },
                  }
                : null
        );
        mockAccountRepository.upsert.mockRejectedValueOnce(
            new ConflictException({
                statusCode: 7011,
                message: 'account.error.workspaceMismatch',
            })
        );

        await expect(
            service.syncAccount(
                'auth-code',
                ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
                'ws-1',
                'user-1'
            )
        ).rejects.toBeInstanceOf(ConflictException);
        expect(mockAccountRepository.upsert).toHaveBeenCalled();
    });

    // Deleting a workspace only soft-deletes its channels, and the row keeps
    // the unique externalId. Connecting it elsewhere purges that leftover.
    it('purges a channel left soft-deleted in a deleted workspace before linking it here', async () => {
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.externalId === 'ext-123' &&
            where.deletedAt?.$ne === null &&
            where.workspace?.id?.$ne === 'ws-1'
                ? {
                      id: 'stale-account',
                      externalId: 'ext-123',
                      workspace: {
                          id: 'ws-deleted',
                          deletedAt: new Date('2026-01-01'),
                      },
                  }
                : null
        );
        mockConversationRepository.deleteByAccount.mockResolvedValueOnce([
            'old-conv',
        ]);

        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(mockConversationRepository.deleteByAccount).toHaveBeenCalledWith(
            'stale-account',
            mockTem
        );
        expect(mockS3.deleteDir).toHaveBeenCalledWith(
            'conversations/old-conv/',
            expect.anything()
        );
        expect(mockTem.nativeDelete).toHaveBeenCalledWith(AccountEntity, {
            id: 'stale-account',
        });
        expect(
            mockTem.nativeDelete.mock.invocationCallOrder.at(-1)
        ).toBeLessThan(
            mockAccountRepository.upsert.mock.invocationCallOrder[0]
        );
    });

    // #662 review: unlinking in A soft-deletes A's row, so it is still
    // there when B links the same channel. A live workspace's row is kept and
    // only its unique externalId is freed, or B could never link it.
    it('frees the externalId of a leftover in another live workspace and keeps its row', async () => {
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.externalId === 'ext-123' &&
            where.deletedAt?.$ne === null &&
            where.workspace?.id?.$ne === 'ws-1'
                ? {
                      id: 'unlinked-account',
                      externalId: 'ext-123',
                      deleted: true,
                      workspace: { id: 'ws-a', deletedAt: null },
                  }
                : null
        );

        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'unlinked-account' },
            { externalId: 'deleted-unlinked-account' }
        );
        // A live workspace's leftover is never purged here.
        expect(
            mockConversationRepository.deleteByAccount
        ).not.toHaveBeenCalled();
        expect(mockAccountRepository.upsert).toHaveBeenCalledWith(
            expect.objectContaining({ externalId: 'ext-123' }),
            expect.anything()
        );
    });

    // A soft-deleted row in this same workspace is revived by the upsert, as
    // before, so its history comes back with it.
    it('leaves a soft-deleted channel of this same workspace for the upsert to revive', async () => {
        await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        // The leftover lookup never looks inside this workspace, so the
        // upsert below matches the row by externalId and revives it.
        expect(mockAccountRepository.findOne).toHaveBeenCalledWith({
            externalId: 'ext-123',
            deletedAt: { $ne: null },
            workspace: { id: { $ne: 'ws-1' } },
        });
        expect(mockTem.nativeDelete).not.toHaveBeenCalled();
        expect(mockAccountRepository.updateRaw).not.toHaveBeenCalled();
    });

    it('excludes accessToken from the returned account', async () => {
        const result = await service.syncAccount(
            'auth-code',
            ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(result.accessToken).toBeUndefined();
    });
});

describe('AccountService - findOneByIdOrSlug', () => {
    let service: AccountService;
    const validId = 'a0000000-0000-4000-8000-000000000001';

    beforeEach(() => {
        jest.clearAllMocks();
        mockAccountRepository.findOne.mockResolvedValue(null);
        service = buildService();
    });

    // S-9: a workspace user must not be able to read another workspace's
    // account by id — scoping is only applied when a workspaceId is passed.
    it('adds workspace to the where conditions when a workspaceId is given', async () => {
        await service.findOneByIdOrSlug(validId, undefined, 'workspace-uuid-1');

        expect(mockAccountRepository.findOne).toHaveBeenCalledWith(
            expect.objectContaining({ workspace: 'workspace-uuid-1' }),
            expect.anything()
        );
    });

    it('omits workspace from the where conditions when no workspaceId is given (admin, cross-tenant)', async () => {
        await service.findOneByIdOrSlug(validId);

        const [where] = mockAccountRepository.findOne.mock.calls[0];
        expect(where).not.toHaveProperty('workspace');
    });

    it('matches a UUID against both id and slug', async () => {
        await service.findOneByIdOrSlug(validId);

        const [where] = mockAccountRepository.findOne.mock.calls[0];
        expect(where.$or).toEqual([{ id: validId }, { slug: validId }]);
    });

    it('matches a non-UUID only against slug', async () => {
        await service.findOneByIdOrSlug('my-page');

        const [where] = mockAccountRepository.findOne.mock.calls[0];
        expect(where).not.toHaveProperty('$or');
        expect(where.slug).toBe('my-page');
    });
});

describe('AccountService - findAccountsNotBelongingToAnyChatbot', () => {
    let service: AccountService;

    beforeEach(() => {
        jest.clearAllMocks();
        mockAccountRepository.find.mockResolvedValue([]);
        service = buildService();
    });

    // Accounts orphaned on a soft-deleted chatbot are free to reuse, the
    // same as accounts with no chatbot at all.
    it('treats an account whose chatbot is soft-deleted as unlinked', async () => {
        await service.findAccountsNotBelongingToAnyChatbot('workspace-uuid-1');

        const [where] = mockAccountRepository.find.mock.calls[0];
        expect(where).toEqual(
            expect.objectContaining({
                deletedAt: null,
                workspace: 'workspace-uuid-1',
                $or: [
                    { chatbot: null },
                    { chatbot: { deletedAt: { $ne: null } } },
                ],
            })
        );
        expect(where).not.toHaveProperty('chatbot');
    });
});

describe('AccountService - deleteSyncAccount', () => {
    let service: AccountService;

    beforeEach(() => {
        jest.clearAllMocks();
        mockEm.find.mockResolvedValue([]);
        mockEm.nativeUpdate.mockResolvedValue(0);
        mockEm.nativeDelete.mockResolvedValue(0);
        mockEm.transactional.mockImplementation(cb => cb(mockTem));
        mockTem.find.mockResolvedValue([]);
        mockTem.nativeDelete.mockResolvedValue(0);
        mockTem.nativeUpdate.mockResolvedValue(0);
        mockS3.deleteDir.mockResolvedValue(undefined);
        mockConversationRepository.deleteByAccount.mockResolvedValue([]);
        mockAccountRepository.deleteMany.mockResolvedValue(undefined);
        mockAccountRepository.delete.mockResolvedValue(undefined);
        mockAccountRepository.save.mockResolvedValue(undefined);
        service = buildService();
    });

    it('invokes platform onUnlink cleanup with the decrypted token when unlinking a Telegram account', async () => {
        const onUnlink = jest.fn().mockResolvedValue(undefined);
        mockOAuthFactory.getService.mockReturnValue({
            ...mockPlatformService,
            onUnlink,
        });
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            accessToken: 'enveloped:raw-bot-token',
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockOAuthFactory.getService).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.TELEGRAM_BOT
        );
        expect(onUnlink).toHaveBeenCalledWith('raw-bot-token');
    });

    it('still unlinks when platform cleanup throws', async () => {
        const onUnlink = jest
            .fn()
            .mockRejectedValue(new Error('telegram down'));
        mockOAuthFactory.getService.mockReturnValue({
            ...mockPlatformService,
            onUnlink,
        });
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            accessToken: 'enveloped:raw-bot-token',
        });

        await expect(
            service.deleteSyncAccount('account-uuid-1', 'ws-1')
        ).resolves.toBe(true);
        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'account-uuid-1' },
            expect.objectContaining({ deleted: true }),
            expect.anything()
        );
    });

    // Jaden (2026-12-04) reversed #658 Q1 (CH-C14): deleting a channel
    // deletes its conversations with everything hanging off them. Customers
    // and orders stay; the account row is still soft-deleted.
    it('soft-deletes the account and deletes its conversations in one transaction', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockEm.transactional).toHaveBeenCalledTimes(1);
        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'account-uuid-1' },
            expect.objectContaining({
                deleted: true,
                deletedAt: expect.any(Date),
                status: ENUM_ACCOUNT_STATUS.INACTIVE,
            }),
            { em: mockTem }
        );
        expect(mockConversationRepository.deleteByAccount).toHaveBeenCalledWith(
            'account-uuid-1',
            mockTem
        );
        // Marked deleted first, so the importer and webhooks stop writing.
        expect(
            mockAccountRepository.updateRaw.mock.invocationCallOrder[0]
        ).toBeLessThan(
            mockConversationRepository.deleteByAccount.mock
                .invocationCallOrder[0]
        );
        expect(mockTem.nativeDelete).not.toHaveBeenCalledWith(
            AccountEntity,
            expect.anything()
        );
    });

    it('deletes the stored photos and files of each deleted conversation before returning', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });
        mockConversationRepository.deleteByAccount.mockResolvedValue([
            'conv-1',
            'conv-2',
        ]);

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockS3.deleteDir).toHaveBeenCalledWith(
            'conversations/conv-1/',
            expect.objectContaining({ access: expect.anything() })
        );
        expect(mockS3.deleteDir).toHaveBeenCalledWith(
            'conversations/conv-2/',
            expect.anything()
        );
    });

    it('retries a failed media folder once and still unlinks when it keeps failing', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });
        mockConversationRepository.deleteByAccount.mockResolvedValue([
            'conv-1',
        ]);
        mockS3.deleteDir.mockRejectedValue(new Error('s3 down'));

        await expect(
            service.deleteSyncAccount('account-uuid-1', 'ws-1')
        ).resolves.toBe(true);
        expect(mockS3.deleteDir).toHaveBeenCalledTimes(2);
    });

    it('touches no storage when the channel has no conversations', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockS3.deleteDir).not.toHaveBeenCalled();
    });

    // The token of a channel nobody can send on again is a secret with no
    // owner: unlinking clears it, and the upsert re-encrypts a fresh one on
    // reconnect.
    it('clears the channel credentials and config on unlink', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'account-uuid-1' },
            expect.objectContaining({
                accessToken: '',
                refreshToken: null,
                tokenExpiresAt: null,
                config: null,
            }),
            expect.anything()
        );
    });

    // Regression test: sub-accounts (pages under a parent account) are a
    // separate entity with their own lifecycle — unlinking the parent must
    // not touch them, their conversations, or call the bulk sub-account delete.
    it('never touches sub-accounts or their rows', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockAccountRepository.deleteMany).not.toHaveBeenCalled();
        expect(mockAccountRepository.updateRaw).toHaveBeenCalledTimes(1);
    });

    it('looks the account up scoped to the given workspace with deletedAt null', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1');

        expect(mockAccountRepository.findOne).toHaveBeenCalledWith(
            {
                id: 'account-uuid-1',
                workspace: 'ws-1',
                deletedAt: null,
            },
            // `account` is a lazy relation: without populate the FK is not
            // selected and a Page's login can never be found (#753).
            { populate: ['account'] }
        );
    });

    // #753: the relation is lazy, so findOne without populate returns the
    // Page with no `account`. The last Page's login then stays linked with
    // its token forever. The mock mirrors MikroORM and only exposes the
    // parent when the query populates it.
    it('populates the parent login so unlinking the last Page removes it', async () => {
        mockAccountRepository.findOne.mockImplementation(
            async (
                where: Record<string, unknown>,
                options?: { populate?: string[] }
            ) => {
                if (where.id === 'page-1') {
                    const page = {
                        id: 'page-1',
                        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    };
                    return options?.populate?.includes('account')
                        ? { ...page, account: { id: 'fb-login-1' } }
                        : page;
                }
                return where.id === 'fb-login-1'
                    ? {
                          id: 'fb-login-1',
                          type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                      }
                    : null;
            }
        );
        mockAccountRepository.getTotal.mockResolvedValue(0);

        await expect(service.unlinkAccount('page-1', 'ws-1')).resolves.toEqual([
            'page-1',
            'fb-login-1',
        ]);
        expect(mockAccountRepository.getTotal).toHaveBeenCalledWith({
            account: 'fb-login-1',
            deletedAt: null,
        });
    });

    it('records who unlinked the channel as deletedBy', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        });

        await service.deleteSyncAccount('account-uuid-1', 'ws-1', 'user-1');

        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'account-uuid-1' },
            expect.objectContaining({ deleted: true, deletedBy: 'user-1' }),
            { em: mockTem }
        );
    });

    // The app hides personal Facebook logins (#406), so people only unlink
    // Pages. Once the last Page goes, the hidden login goes with it, or it
    // keeps the Facebook account tied to this workspace.
    it('also unlinks the hidden Facebook login when its last Page is unlinked', async () => {
        mockAccountRepository.findOne.mockImplementation(async where =>
            where.id === 'page-1'
                ? {
                      id: 'page-1',
                      type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                      account: { id: 'fb-login-1' },
                  }
                : where.id === 'fb-login-1'
                  ? {
                        id: 'fb-login-1',
                        type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                    }
                  : null
        );
        mockAccountRepository.getTotal.mockResolvedValue(0);

        await expect(service.unlinkAccount('page-1', 'ws-1')).resolves.toEqual([
            'page-1',
            'fb-login-1',
        ]);

        expect(mockAccountRepository.getTotal).toHaveBeenCalledWith({
            account: 'fb-login-1',
            deletedAt: null,
        });
        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'page-1' },
            expect.objectContaining({ deleted: true }),
            expect.anything()
        );
        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'fb-login-1' },
            expect.objectContaining({ deleted: true }),
            expect.anything()
        );
    });

    it('keeps the Facebook login while it still has other Pages', async () => {
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'page-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            account: { id: 'fb-login-1' },
        });
        mockAccountRepository.getTotal.mockResolvedValue(1);

        await service.deleteSyncAccount('page-1', 'ws-1');

        expect(mockAccountRepository.updateRaw).not.toHaveBeenCalledWith(
            { id: 'fb-login-1' },
            expect.anything()
        );
    });

    // S-9: a delete request for an id that belongs to another workspace
    // must be indistinguishable from an unknown id — no cleanup, no write.
    it('returns false for an id belonging to another workspace, without running unlink cleanup or any write', async () => {
        mockAccountRepository.findOne.mockResolvedValue(null);

        const result = await service.deleteSyncAccount(
            'account-uuid-1',
            'ws-1'
        );

        expect(result).toBe(false);
        expect(mockOAuthFactory.getService).not.toHaveBeenCalled();
        expect(mockAccountRepository.updateRaw).not.toHaveBeenCalled();
        expect(mockEm.nativeDelete).not.toHaveBeenCalled();
    });
});

// Meta data deletion callback: the person removed the app and asked Meta to
// have their data deleted. Their Facebook login (name, avatar, user token) is
// unlinked in every workspace; the pages stay with the business, but lose the
// page tokens that were issued under that person's grant.
describe('AccountService - deleteFacebookUserData', () => {
    let service: AccountService;

    beforeEach(() => {
        jest.clearAllMocks();
        mockEm.transactional.mockImplementation(cb => cb(mockTem));
        mockTem.find.mockResolvedValue([]);
        mockOAuthFactory.getService.mockReturnValue(mockPlatformService);
        service = buildService();
    });

    it('looks up only Facebook logins with that app-scoped user id', async () => {
        mockAccountRepository.find.mockResolvedValue([]);

        await service.deleteFacebookUserData('fb-user-1');

        expect(mockAccountRepository.find).toHaveBeenCalledWith({
            externalId: 'fb-user-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            deletedAt: null,
        });
    });

    it('unlinks each matching login in its own workspace and returns how many', async () => {
        mockAccountRepository.find.mockResolvedValue([
            {
                id: 'account-uuid-1',
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                workspace: { id: 'ws-1' },
            },
        ]);
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
        });

        const deleted = await service.deleteFacebookUserData('fb-user-1');

        expect(deleted).toEqual(['account-uuid-1']);
        expect(mockAccountRepository.findOne).toHaveBeenCalledWith(
            {
                id: 'account-uuid-1',
                workspace: 'ws-1',
                deletedAt: null,
            },
            { populate: ['account'] }
        );
        expect(mockAccountRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'account-uuid-1' },
            expect.objectContaining({ deleted: true }),
            expect.anything()
        );
        expect(mockTem.nativeDelete).not.toHaveBeenCalled();
    });

    // The parent FK is `on delete set null`, so the pages have to be found
    // before the login row goes.
    it('clears the token of every page linked through that login and marks it inactive, before the login is unlinked', async () => {
        mockAccountRepository.find.mockResolvedValue([
            {
                id: 'account-uuid-1',
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
                workspace: { id: 'ws-1' },
            },
        ]);
        mockAccountRepository.findOne.mockResolvedValue({
            id: 'account-uuid-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
        });

        await service.deleteFacebookUserData('fb-user-1');

        expect(mockAccountRepository.updateManyRaw).toHaveBeenCalledWith(
            {
                account: 'account-uuid-1',
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            },
            { accessToken: '', status: ENUM_ACCOUNT_STATUS.INACTIVE }
        );
        expect(
            mockAccountRepository.updateManyRaw.mock.invocationCallOrder[0]
        ).toBeLessThan(
            mockAccountRepository.updateRaw.mock.invocationCallOrder[0]
        );
    });

    it('returns nothing when we hold nothing for that person', async () => {
        mockAccountRepository.find.mockResolvedValue([]);

        await expect(
            service.deleteFacebookUserData('unknown')
        ).resolves.toEqual([]);
        expect(mockAccountRepository.updateManyRaw).not.toHaveBeenCalled();
        expect(mockEm.transactional).not.toHaveBeenCalled();
    });
});

// Meta deauthorize callback: the person removed the app, so the grant behind
// every token it issued them is gone. The logins are marked disconnected and
// the pages connected through them lose their dead token — nothing is deleted.
describe('AccountService - deauthorizeFacebookUserData', () => {
    let service: AccountService;

    beforeEach(() => {
        jest.clearAllMocks();
        mockEm.transactional.mockImplementation(cb => cb(mockTem));
        mockTem.find.mockResolvedValue([]);
        mockOAuthFactory.getService.mockReturnValue(mockPlatformService);
        service = buildService();
    });

    it('looks up only Facebook logins with that app-scoped user id', async () => {
        mockAccountRepository.find.mockResolvedValue([]);

        await service.deauthorizeFacebookUserData('fb-user-1');

        expect(mockAccountRepository.find).toHaveBeenCalledWith({
            externalId: 'fb-user-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            deletedAt: null,
        });
    });

    it('marks the login and the pages linked through it inactive, clearing both tokens', async () => {
        mockAccountRepository.find.mockResolvedValue([
            { id: 'account-uuid-1', workspace: { id: 'ws-1' } },
        ]);

        const ids = await service.deauthorizeFacebookUserData('fb-user-1');

        expect(ids).toEqual(['account-uuid-1']);
        expect(mockAccountRepository.updateManyRaw).toHaveBeenCalledWith(
            {
                account: { $in: ['account-uuid-1'] },
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            },
            { accessToken: '', status: ENUM_ACCOUNT_STATUS.INACTIVE }
        );
        expect(mockAccountRepository.updateManyRaw).toHaveBeenCalledWith(
            { id: { $in: ['account-uuid-1'] } },
            { accessToken: '', status: ENUM_ACCOUNT_STATUS.INACTIVE }
        );
    });

    it('deletes nothing — deauthorizing is not a deletion request', async () => {
        mockAccountRepository.find.mockResolvedValue([
            { id: 'account-uuid-1', workspace: { id: 'ws-1' } },
        ]);

        await service.deauthorizeFacebookUserData('fb-user-1');

        expect(mockTem.nativeDelete).not.toHaveBeenCalled();
        expect(mockEm.transactional).not.toHaveBeenCalled();
    });

    it('returns nothing and writes nothing when we hold nothing for that person', async () => {
        mockAccountRepository.find.mockResolvedValue([]);

        await expect(
            service.deauthorizeFacebookUserData('unknown')
        ).resolves.toEqual([]);
        expect(mockAccountRepository.updateManyRaw).not.toHaveBeenCalled();
    });
});

// S-7: the admin write paths (create / upsert / update) used to store the
// token exactly as the DTO carried it, so a plaintext row later decrypted to
// garbage and the refresh cron blocked the account. Every write path must put
// an enveloped value on the entity, and must never re-wrap one.
describe('AccountService - create', () => {
    let service: AccountService;

    const baseCreateDto = {
        link: 'https://example.com/ext-123',
        name: 'Test User',
        accessToken: 'raw-access-token',
        type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        workspace: 'workspace-uuid-1',
    };

    beforeEach(() => {
        jest.clearAllMocks();
        mockAccountRepository.create.mockImplementation(
            (entity: AccountEntity) => Promise.resolve(entity)
        );
        service = buildService();
    });

    it('encrypts a plaintext access token before persisting', async () => {
        await service.create({ ...baseCreateDto } as any);

        const [entity] = mockAccountRepository.create.mock.calls[0];
        expect(entity.accessToken).toBe('enveloped:raw-access-token');
    });

    it('leaves an already enveloped access token untouched', async () => {
        await service.create({
            ...baseCreateDto,
            accessToken: 'v1:v1:iv:tag:cipher',
        } as any);

        const [entity] = mockAccountRepository.create.mock.calls[0];
        expect(entity.accessToken).toBe('v1:v1:iv:tag:cipher');
        expect(mockEncryption.envelopeEncrypt).not.toHaveBeenCalled();
    });

    it('does not copy DTO keys that are not entity fields onto the entity', async () => {
        await service.create({
            ...baseCreateDto,
            addedBy: 'user-uuid-1',
            cookies: ['c1'],
            proxies: ['p1'],
            role: 'SUPER_ADMIN',
        } as any);

        const [entity] = mockAccountRepository.create.mock.calls[0];
        expect(entity).not.toHaveProperty('cookies');
        expect(entity).not.toHaveProperty('proxies');
        expect(entity).not.toHaveProperty('addedBy');
        expect(entity).not.toHaveProperty('role');
    });

    it('resolves the workspace id into an entity reference', async () => {
        await service.create({ ...baseCreateDto } as any);

        expect(mockEm.getReference).toHaveBeenCalledWith(
            expect.anything(),
            'workspace-uuid-1'
        );
    });
});

describe('AccountService - upsert', () => {
    let service: AccountService;

    const baseUpsertDto = {
        link: 'https://example.com/ext-123',
        name: 'Test User',
        accessToken: 'raw-access-token',
        type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        workspace: 'workspace-uuid-1',
    };

    beforeEach(() => {
        jest.clearAllMocks();
        mockAccountRepository.upsert.mockResolvedValue(mockUpsertedAccount);
        service = buildService();
    });

    it('encrypts a plaintext access token before persisting', async () => {
        await service.upsert({ ...baseUpsertDto } as any);

        const [entity] = mockAccountRepository.upsert.mock.calls[0];
        expect(entity.accessToken).toBe('enveloped:raw-access-token');
    });

    it('leaves an already enveloped access token untouched', async () => {
        await service.upsert({
            ...baseUpsertDto,
            accessToken: 'v1:v1:iv:tag:cipher',
        } as any);

        const [entity] = mockAccountRepository.upsert.mock.calls[0];
        expect(entity.accessToken).toBe('v1:v1:iv:tag:cipher');
        expect(mockEncryption.envelopeEncrypt).not.toHaveBeenCalled();
    });
});

describe('AccountService - update', () => {
    let service: AccountService;

    function buildAccount(): AccountEntity {
        return {
            id: 'account-uuid-1',
            name: 'Old Name',
            accessToken: 'v1:v1:iv:tag:old-cipher',
            status: ENUM_ACCOUNT_STATUS.ACTIVE,
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
        } as AccountEntity;
    }

    beforeEach(() => {
        jest.clearAllMocks();
        mockAccountRepository.save.mockImplementation((entity: AccountEntity) =>
            Promise.resolve(entity)
        );
        service = buildService();
    });

    it('encrypts a plaintext access token before saving', async () => {
        const account = buildAccount();

        await service.update(account, {
            accessToken: 'raw-access-token',
        } as any);

        expect(account.accessToken).toBe('enveloped:raw-access-token');
    });

    it('leaves an already enveloped access token untouched', async () => {
        const account = buildAccount();

        await service.update(account, {
            accessToken: 'v1:v1:iv:tag:cipher',
        } as any);

        expect(account.accessToken).toBe('v1:v1:iv:tag:cipher');
        expect(mockEncryption.envelopeEncrypt).not.toHaveBeenCalled();
    });

    // S-8: mass assignment. The pipe whitelist strips unknown keys at the
    // edge, but the service must not copy them either — it is also called
    // with DTOs the controller has spread into.
    it('ignores keys that are not declared update fields', async () => {
        const account = buildAccount();

        await service.update(account, {
            name: 'New Name',
            deletedAt: new Date('2020-01-01'),
            createdBy: 'someone-else',
            id: 'another-account-uuid',
        } as any);

        expect(account.name).toBe('New Name');
        expect(account.id).toBe('account-uuid-1');
        expect(account.deletedAt).toBeUndefined();
        expect(account.createdBy).toBeUndefined();
    });

    it('resolves a workspace id into an entity reference', async () => {
        const account = buildAccount();

        await service.update(account, {
            workspace: 'workspace-uuid-1',
        } as any);

        expect(mockEm.getReference).toHaveBeenCalledWith(
            expect.anything(),
            'workspace-uuid-1'
        );
        expect(account.workspace).toEqual({ id: 'workspace-uuid-1' });
    });

    it('leaves fields the DTO does not carry alone', async () => {
        const account = buildAccount();

        await service.update(account, { name: 'New Name' } as any);

        expect(account.type).toBe(ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT);
        expect(account.status).toBe(ENUM_ACCOUNT_STATUS.ACTIVE);
        expect(account.accessToken).toBe('v1:v1:iv:tag:old-cipher');
    });
});

describe('AccountService - mapList', () => {
    const entity = (toObject: () => Record<string, unknown>) =>
        ({ toObject }) as any;

    it('trims the linked chatbot to id, name and business type', () => {
        const [mapped] = buildService().mapList([
            entity(() => ({
                id: 'account-1',
                name: 'Axios Page',
                chatbot: {
                    id: 'bot-1',
                    name: 'Axios Bot',
                    type: 'restaurant',
                    generalKnowledge: 'secret',
                },
            })),
        ]);

        expect(mapped.chatbot).toStrictEqual({
            id: 'bot-1',
            name: 'Axios Bot',
            type: 'restaurant',
        });
    });

    it('returns null when the channel has no chatbot', () => {
        const [mapped] = buildService().mapList([
            entity(() => ({ id: 'account-1', name: 'Axios Page' })),
        ]);

        expect(mapped.chatbot).toBeNull();
    });

    it('returns null when the linked chatbot is soft-deleted', () => {
        const [mapped] = buildService().mapList([
            entity(() => ({
                id: 'account-1',
                name: 'Axios Page',
                chatbot: {
                    id: 'bot-9',
                    name: 'Old Bot',
                    deletedAt: new Date(),
                },
            })),
        ]);

        expect(mapped.chatbot).toBeNull();
    });

    // Callers that do not populate the relation (admin list, unlinked list)
    // get the identifier value, not an entity: it must never surface as a
    // chatbot summary.
    it('returns null when the relation is an unpopulated reference id', () => {
        const [mapped] = buildService().mapList([
            entity(() => ({
                id: 'account-1',
                name: 'Axios Page',
                chatbot: 'bot-1',
            })),
        ]);

        expect(mapped.chatbot).toBeNull();
    });
});

describe('AccountService - mapList keeps secrets out', () => {
    // MikroORM v6 entities have no toObject(), so mapList spreads the
    // instance: a hidden property is still enumerable there (#615).
    it('drops the channel config, which holds the API signing secret', () => {
        const [mapped] = buildService().mapList([
            {
                id: 'account-api',
                name: 'Partner API',
                type: ENUM_ACCOUNT_TYPE.API_CHANNEL,
                config: {
                    callbackUrl: 'https://partner.example.com/cb',
                    signingSecret: 'v1:v1:iv:tag:ciphertext',
                },
            } as any,
        ]);
        const view = mapped as any;

        expect(view.config).toBeUndefined();
        expect(JSON.stringify(view)).not.toContain('signingSecret');
    });

    it('drops access and refresh tokens', () => {
        const [mapped] = buildService().mapList([
            {
                id: 'account-fb',
                name: 'Axios Page',
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                accessToken: 'v1:v1:iv:tag:access',
                refreshToken: 'v1:v1:iv:tag:refresh',
            } as any,
        ]);
        const view = mapped as any;

        expect(view.accessToken).toBeUndefined();
        expect(view.refreshToken).toBeUndefined();
        expect(JSON.stringify(view)).not.toContain('v1:v1');
    });

    // The workspace channel list populates who linked and last changed each
    // channel. A populated user carries every column, so only the public
    // fields may travel to workspace members.
    it('returns only the public fields of the audit users', () => {
        const user = {
            id: 'u1',
            name: 'Ada',
            username: 'ada',
            email: 'ada@example.com',
            password: 'argon2-hash',
            salt: 'salt',
            mfaSecret: 'secret',
        };
        const [mapped] = buildService().mapList([
            {
                id: 'account-fb',
                name: 'Axios Page',
                createdBy: user,
                updatedBy: user,
            } as any,
        ]);
        const view = JSON.parse(JSON.stringify(mapped));

        for (const by of [view.createdBy, view.updatedBy]) {
            expect(by).toMatchObject({
                id: 'u1',
                name: 'Ada',
                email: 'ada@example.com',
            });
            expect(by).not.toHaveProperty('password');
            expect(by).not.toHaveProperty('salt');
            expect(by).not.toHaveProperty('mfaSecret');
        }
    });

    it('leaves an unpopulated audit user as it is', () => {
        const [mapped] = buildService().mapList([
            { id: 'account-fb', createdBy: 'u1' } as any,
        ]);

        expect((mapped as any).createdBy).toBe('u1');
    });
});
