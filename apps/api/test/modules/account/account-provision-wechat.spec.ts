import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { AccountProvisionService } from '../../../src/modules/account/services/account-provision.service';

const BASE = 'https://api.example.com';
const AES_KEY = 'a'.repeat(43);

function makeService(existingConfig?: Record<string, string>) {
    const created: any[] = [];
    const stored: any = {
        id: 'acc-wx',
        externalId: 'wx123',
        type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
        config: existingConfig,
    };
    const accountRepository = {
        create: jest.fn(async (data: any) => {
            const row = { id: `acc-${created.length + 1}`, ...data };
            created.push(row);
            return row;
        }),
        findOne: jest.fn(async () => stored),
        save: jest.fn(async (row: any) => row),
    };
    const helperEncryption = {
        envelopeEncrypt: (v: string) => `enc(${v})`,
        envelopeDecrypt: (v: string) => v.replace(/^enc\((.*)\)$/, '$1'),
    };
    const config = {
        get: (key: string) =>
            ({
                'app.backendUrl': BASE,
                'app.globalPrefix': '/api',
                'app.urlVersion.prefix': 'v',
                'app.urlVersion.version': '1',
                'wechat.egressIps': ['34.1.2.3'],
            })[key],
    };
    const accountService = {
        syncAccount: jest.fn(async () => ({ id: 'acc-wx' })),
    };
    const service = new AccountProvisionService(
        { getReference: (_e: unknown, id: string) => ({ id }) } as any,
        accountRepository as any,
        { random: (n: number) => 'x'.repeat(n) } as any,
        helperEncryption as any,
        {
            withSlots: jest.fn((_ws: string, work: (s: any) => unknown) =>
                work({ take: async () => undefined })
            ),
        } as any,
        accountService as any,
        config as any
    );
    return { service, accountRepository, accountService, stored, created };
}

describe('AccountProvisionService.provisionWechat', () => {
    const input = {
        workspaceId: 'ws-1',
        name: 'Moc WeChat',
        appId: 'wx123',
        appSecret: 'secret',
        encodingAesKey: AES_KEY,
        actionBy: 'user-1',
    };

    it('links through the WeChat credential check and stores the keys encrypted', async () => {
        const { service, accountService, accountRepository, stored } =
            makeService();

        const result = await service.provisionWechat(input);

        expect(accountService.syncAccount).toHaveBeenCalledWith(
            JSON.stringify({
                appId: 'wx123',
                appSecret: 'secret',
                name: 'Moc WeChat',
            }),
            ENUM_ACCOUNT_TYPE.WECHAT_OA,
            'ws-1',
            'user-1'
        );
        expect(result.token).toHaveLength(32);
        expect(stored.config).toEqual({
            token: `enc(${result.token})`,
            encodingAesKey: `enc(${AES_KEY})`,
        });
        expect(accountRepository.save).toHaveBeenCalledWith(stored, {
            actionBy: 'user-1',
        });
    });

    it('keeps the Token on a reconnect so the WeChat settings stay valid', async () => {
        const { service } = makeService({
            token: 'enc(kept-token)',
            encodingAesKey: 'enc(old)',
        });

        const result = await service.provisionWechat(input);

        expect(result.token).toBe('kept-token');
    });

    it('returns the server settings the shop pastes into WeChat', async () => {
        const { service, stored } = makeService({
            token: 'enc(tok)',
            encodingAesKey: `enc(${AES_KEY})`,
        });

        expect(service.wechatServerConfig(stored)).toEqual({
            id: 'acc-wx',
            serverUrl: `${BASE}/api/v1/public/webhooks/wechat/wx123`,
            token: 'tok',
            egressIps: ['34.1.2.3'],
        });
    });
});
