import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { AccountProvisionService } from '../../../src/modules/account/services/account-provision.service';

const BASE = 'https://api.example.com';

function makeService() {
    const created: any[] = [];
    const accountRepository = {
        create: jest.fn(async (data: any) => {
            const row = { id: `acc-${created.length + 1}`, ...data };
            created.push(row);
            return row;
        }),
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
            })[key],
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
        config as any
    );
    return { service, created };
}

describe('AccountProvisionService.provisionKakao', () => {
    it('creates a KAKAO_CHANNEL account with an encrypted skill secret', async () => {
        const { service, created } = makeService();

        const result = await service.provisionKakao({
            workspaceId: 'ws-1',
            name: 'Moc Kakao',
            actionBy: 'user-1',
        });

        const row = created[0];
        expect(row.type).toBe(ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL);
        expect(row.config).toEqual({ skillSecret: `enc(${'x'.repeat(32)})` });
        expect(result.account).toBe(row);
    });

    it('builds the skill URL with the account key and secret', async () => {
        const { service, created } = makeService();
        await service.provisionKakao({
            workspaceId: 'ws-1',
            name: 'Moc Kakao',
            actionBy: 'user-1',
        });

        expect(service.kakaoSkillUrl(created[0])).toEqual({
            id: created[0].id,
            skillUrl: `${BASE}/api/v1/public/webhooks/kakao/${created[0].externalId}/${'x'.repeat(32)}`,
        });
    });
});
