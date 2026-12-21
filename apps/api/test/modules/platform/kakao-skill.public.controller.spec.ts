import { KakaoSkillPublicController } from '../../../src/modules/platform/controllers/kakao-skill.public.controller';
import { KakaoPlatformAdapter } from '../../../src/modules/platform/adapters/kakao/kakao.platform-adapter';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { ENUM_INBOUND_DROP } from '../../../src/modules/platform/constants/inbound-drop.constant';
import { CALLBACK, skillRequest } from './kakao.fixtures';

const account = {
    id: 'acc-k',
    externalId: 'key-1',
    type: ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
    config: { skillSecret: 'enc:s3cret' },
};

function setup(found: unknown = account) {
    const store = new Map<string, unknown>();
    const adapter = new KakaoPlatformAdapter(
        {} as any,
        {
            set: async (k: string, v: unknown) => void store.set(k, v),
        } as any
    );
    const inbox = { accept: jest.fn().mockResolvedValue(undefined) };
    const drops = { report: jest.fn().mockResolvedValue(undefined) };
    const controller = new KakaoSkillPublicController(
        {
            findOne: jest.fn().mockResolvedValue(found),
            decryptToken: (s: string) => s.replace('enc:', ''),
        } as any,
        { get: () => adapter } as any,
        inbox as any,
        drops as any
    );
    const res: any = {
        status: jest.fn(() => res),
        send: jest.fn(() => res),
        json: jest.fn(() => res),
    };
    return { controller, inbox, drops, res, store };
}

const req = (body: string) => ({ rawBody: Buffer.from(body) }) as any;

describe('KakaoSkillPublicController.receive', () => {
    it('holds the callback, queues the message and asks Kakao to wait', async () => {
        const { controller, inbox, res, store } = setup();
        await controller.receive('key-1', 's3cret', req(skillRequest()), res);
        expect(store.get('kakao-callback:acc-k:bukUSER')).toBe(CALLBACK);
        expect(inbox.accept).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL,
            expect.objectContaining({
                accountKey: 'key-1',
                senderId: 'bukUSER',
                dedupeKey: expect.stringMatching(/^key-1:cb:/),
            })
        );
        expect(res.json).toHaveBeenCalledWith({
            version: '2.0',
            useCallback: true,
        });
    });

    it('refuses a wrong secret', async () => {
        const { controller, inbox, drops, res } = setup();
        await controller.receive('key-1', 'guess', req(skillRequest()), res);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(inbox.accept).not.toHaveBeenCalled();
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
            })
        );
    });

    it('answers at once and reports it when the block has Callback off', async () => {
        const { controller, inbox, drops, res } = setup();
        await controller.receive(
            'key-1',
            's3cret',
            req(skillRequest({ callbackUrl: null })),
            res
        );
        expect(inbox.accept).toHaveBeenCalled();
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.KAKAO_CALLBACK_OFF,
            })
        );
        const body = res.json.mock.calls[0][0];
        expect(body.template.outputs[0].simpleText.text).toEqual(
            expect.any(String)
        );
    });

    it('is not found for an unknown channel', async () => {
        const { controller, res } = setup(null);
        await controller.receive('nope', 's3cret', req(skillRequest()), res);
        expect(res.status).toHaveBeenCalledWith(404);
    });
});
