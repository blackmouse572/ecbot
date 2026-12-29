import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AccountLinkPickService } from '../../../../src/modules/account/services/account-link-pick.service';
import {
    ENUM_ACCOUNT_LINK_CANDIDATE_STATE,
    ENUM_ACCOUNT_TYPE,
} from '../../../../src/modules/account/enums/account.enum';

const login = {
    accessToken: 'user-token',
    externalId: 'login-1',
    name: 'Ngọc Anh',
};
const pages = ['p1', 'p2', 'p3'].map(id => ({
    id,
    name: `Page ${id}`,
    access_token: `pt-${id}`,
    picture: { data: { url: `https://img/${id}` } },
}));

function build({
    here = [] as string[],
    elsewhere = {} as Record<string, { member: boolean }>,
    quota = { used: 0, limit: null as number | null },
} = {}) {
    const store = new Map<string, string>();
    const accountService = {
        exchangeCode: jest.fn(async () => login),
        listFacebookPages: jest.fn(async () => pages),
        linkExchanged: jest.fn(async () => ({ id: 'linked' })),
    };
    const other = { id: 'ws-other', name: 'Spa Hoa Xinh' };
    const accountRepository = {
        findLiveByExternalIds: jest.fn(async (ids: string[]) =>
            ids.flatMap(externalId =>
                here.includes(externalId)
                    ? [{ externalId, workspace: { id: 'ws-1' } }]
                    : elsewhere[externalId]
                      ? [{ externalId, workspace: other }]
                      : []
            )
        ),
        workspaceIdsOfUser: jest.fn(
            async () =>
                new Set(
                    Object.values(elsewhere).some(e => e.member)
                        ? [other.id]
                        : []
                )
        ),
    };
    const values = {
        set: jest.fn(async (k: string, v: string) => void store.set(k, v)),
        get: jest.fn(async (k: string) => store.get(k) ?? null),
        delete: jest.fn(async (k: string) => void store.delete(k)),
    };
    const service = new AccountLinkPickService(
        accountService as any,
        accountRepository as any,
        { getQuota: jest.fn(async () => quota) } as any,
        {
            envelopeEncrypt: (v: string) => `enc:${v}`,
            envelopeDecrypt: (v: string) => v.replace(/^enc:/, ''),
        } as any,
        values as any
    );
    return { service, accountService, accountRepository, values, store };
}

describe('AccountLinkPickService', () => {
    it('lists every Page with its state and connects nothing', async () => {
        const { service, accountService, accountRepository, store } = build({
            here: ['p1'],
            elsewhere: { p3: { member: false } },
        });

        const preview = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(preview.candidates.map(c => [c.externalId, c.state])).toEqual([
            ['p1', ENUM_ACCOUNT_LINK_CANDIDATE_STATE.LINKED_HERE],
            ['p2', ENUM_ACCOUNT_LINK_CANDIDATE_STATE.AVAILABLE],
            ['p3', ENUM_ACCOUNT_LINK_CANDIDATE_STATE.LINKED_ELSEWHERE],
        ]);
        // A non-member is not told which workspace has the Page.
        expect(preview.candidates[2].workspace).toBeUndefined();
        // One lookup for every Page, not one per Page.
        expect(accountRepository.findLiveByExternalIds).toHaveBeenCalledTimes(
            1
        );
        expect(preview.candidates[1].avatar).toBe('https://img/p2');
        expect(preview.slotsLeft).toBeNull();
        expect(accountService.linkExchanged).not.toHaveBeenCalled();
        // Tokens are stored encrypted.
        expect([...store.values()][0].startsWith('enc:')).toBe(true);
    });

    it('reports the channels the plan still allows', async () => {
        const { service } = build({ quota: { used: 2, limit: 5 } });

        const preview = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(preview.slotsLeft).toBe(3);
    });

    it('connects only the picked Page, plus the ones already here, never one elsewhere', async () => {
        const { service, accountService, store } = build({
            here: ['p1'],
            elsewhere: { p3: { member: false } },
        });
        const { selectionId } = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        await service.confirm(selectionId, ['p2', 'p3'], 'ws-1', 'user-1');

        const [profile, platform, linkedPages, ws, actor] = accountService
            .linkExchanged.mock.calls[0] as any[];
        expect(profile).toEqual(login);
        expect(platform).toBe(ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT);
        expect(linkedPages.map((p: { id: string }) => p.id)).toEqual([
            'p1',
            'p2',
        ]);
        expect([ws, actor]).toEqual(['ws-1', 'user-1']);
        expect(store.size).toBe(0);
    });

    it('names the other workspace to one of its members', async () => {
        const { service } = build({ elsewhere: { p3: { member: true } } });

        const { candidates } = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        expect(candidates[2].workspace).toEqual({ name: 'Spa Hoa Xinh' });
    });

    it('reconnects the Pages already here with no new pick', async () => {
        const { service, accountService } = build({
            here: ['p1', 'p2'],
            quota: { used: 2, limit: 2 },
        });
        const { selectionId } = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        await service.confirm(selectionId, [], 'ws-1', 'user-1');

        const [, , linkedPages] = accountService.linkExchanged.mock
            .calls[0] as any[];
        expect(linkedPages.map((p: { id: string }) => p.id)).toEqual([
            'p1',
            'p2',
        ]);
    });

    it('refuses a confirm with nothing it can connect', async () => {
        const { service } = build({ elsewhere: { p3: { member: false } } });
        const { selectionId } = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        await expect(
            service.confirm(selectionId, ['p3'], 'ws-1', 'user-1')
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses an expired selection, or one from another user or workspace', async () => {
        const { service } = build();
        const { selectionId } = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            'ws-1',
            'user-1'
        );

        await expect(
            service.confirm(selectionId, ['p1'], 'ws-1', 'user-2')
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
            service.confirm(selectionId, ['p1'], 'ws-2', 'user-1')
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
            service.confirm('missing', ['p1'], 'ws-1', 'user-1')
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('connects the picked WhatsApp numbers, the first standing in for the login', async () => {
        const { service, accountService } = build();
        accountService.exchangeCode.mockResolvedValueOnce({
            ...login,
            externalId: 'n1',
            name: '0901 234 567',
            additionalAccounts: [
                { ...login, externalId: 'n2', name: '0901 234 568' },
                { ...login, externalId: 'n3', name: '0901 234 569' },
            ],
        } as any);
        const { selectionId, candidates } = await service.preview(
            'code',
            ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
            'ws-1',
            'user-1'
        );
        expect(candidates.map(c => c.externalId)).toEqual(['n1', 'n2', 'n3']);
        expect(accountService.listFacebookPages).not.toHaveBeenCalled();

        await service.confirm(selectionId, ['n2', 'n3'], 'ws-1', 'user-1');

        const [profile, , linkedPages] = accountService.linkExchanged.mock
            .calls[0] as any[];
        expect(profile.externalId).toBe('n2');
        expect(
            profile.additionalAccounts.map(
                (n: { externalId: string }) => n.externalId
            )
        ).toEqual(['n3']);
        expect(linkedPages).toEqual([]);
    });
});
