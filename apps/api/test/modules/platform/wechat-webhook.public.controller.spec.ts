import { WechatWebhookPublicController } from '../../../src/modules/platform/controllers/wechat-webhook.public.controller';
import { WechatPlatformAdapter } from '../../../src/modules/platform/adapters/wechat/wechat.platform-adapter';
import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { ENUM_INBOUND_DROP } from '../../../src/modules/platform/constants/inbound-drop.constant';
import {
    AES_KEY,
    APP_ID,
    encryptLikeWechat,
    sha1Sorted,
} from './wechat.fixtures';

const TOKEN = 'wechatToken123';

function setup(
    account: unknown = {
        id: 'acc-1',
        externalId: APP_ID,
        type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
        config: { token: `enc:${TOKEN}`, encodingAesKey: `enc:${AES_KEY}` },
    }
) {
    const adapter = new WechatPlatformAdapter(
        { get: () => undefined } as any,
        {} as any,
        {} as any,
        {} as any
    );
    const accountService = {
        findOne: jest.fn().mockResolvedValue(account),
        decryptToken: (s: string) => s.replace('enc:', ''),
    };
    const inbox = { accept: jest.fn().mockResolvedValue(undefined) };
    const drops = { report: jest.fn().mockResolvedValue(undefined) };
    const controller = new WechatWebhookPublicController(
        accountService as any,
        { get: () => adapter } as any,
        inbox as any,
        drops as any
    );
    const res: any = {
        status: jest.fn(() => res),
        send: jest.fn(() => res),
        type: jest.fn(() => res),
    };
    return { controller, inbox, drops, res, accountService };
}

const inner = `<xml><ToUserName><![CDATA[gh_abc]]></ToUserName><FromUserName><![CDATA[oOPENID]]></FromUserName><CreateTime>1700000000</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[có bàn không]]></Content><MsgId>987</MsgId></xml>`;

function sealed(message = inner) {
    const encrypt = encryptLikeWechat(message);
    const timestamp = '1700000001';
    const nonce = 'n0nce';
    return {
        query: {
            encrypt_type: 'aes',
            timestamp,
            nonce,
            msg_signature: sha1Sorted(TOKEN, timestamp, nonce, encrypt),
        },
        req: {
            rawBody: Buffer.from(
                `<xml><ToUserName><![CDATA[gh_abc]]></ToUserName><Encrypt><![CDATA[${encrypt}]]></Encrypt></xml>`
            ),
        } as any,
    };
}

describe('WechatWebhookPublicController.verify', () => {
    it('echoes echostr when the signature matches the account Token', async () => {
        const { controller, res } = setup();
        await controller.verify(
            APP_ID,
            {
                timestamp: '1',
                nonce: 'n',
                echostr: 'hello',
                signature: sha1Sorted(TOKEN, '1', 'n'),
            },
            res
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.send).toHaveBeenCalledWith('hello');
    });

    it('refuses a wrong signature', async () => {
        const { controller, res } = setup();
        await controller.verify(
            APP_ID,
            { timestamp: '1', nonce: 'n', echostr: 'hello', signature: 'x' },
            res
        );
        expect(res.status).toHaveBeenCalledWith(403);
    });
});

describe('WechatWebhookPublicController.receive', () => {
    it('opens a sealed message and queues it before answering success', async () => {
        const { controller, inbox, res } = setup();
        const { query, req } = sealed();
        await controller.receive(APP_ID, query, req, res);
        expect(inbox.accept).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.WECHAT_OA,
            expect.objectContaining({
                accountKey: APP_ID,
                senderId: 'oOPENID',
                text: 'có bàn không',
                dedupeKey: `${APP_ID}:987`,
            })
        );
        expect(res.send).toHaveBeenCalledWith('success');
    });

    it('refuses a tampered body', async () => {
        const { controller, inbox, drops, res } = setup();
        const { query, req } = sealed();
        const other = sealed('<xml><MsgType>text</MsgType></xml>');
        await controller.receive(APP_ID, query, other.req, res);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(inbox.accept).not.toHaveBeenCalled();
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
            })
        );
        void req;
    });

    it('refuses plain mode, whose signature does not cover the body', async () => {
        const { controller, inbox, res } = setup();
        await controller.receive(
            APP_ID,
            {
                timestamp: '1',
                nonce: 'n',
                signature: sha1Sorted(TOKEN, '1', 'n'),
            },
            { rawBody: Buffer.from(inner) } as any,
            res
        );
        expect(res.status).toHaveBeenCalledWith(403);
        expect(inbox.accept).not.toHaveBeenCalled();
    });

    it('acks an unknown app so WeChat stops retrying', async () => {
        const { controller, inbox, drops, res } = setup(null);
        const { query, req } = sealed();
        await controller.receive(APP_ID, query, req, res);
        expect(res.send).toHaveBeenCalledWith('success');
        expect(inbox.accept).not.toHaveBeenCalled();
        expect(drops.report).toHaveBeenCalledWith(
            expect.objectContaining({ reason: ENUM_INBOUND_DROP.NO_ACCOUNT })
        );
    });

    it('answers 500 when the message cannot be queued, so WeChat retries', async () => {
        const { controller, inbox, res } = setup();
        inbox.accept.mockRejectedValueOnce(new Error('tasks down'));
        const { query, req } = sealed();
        await controller.receive(APP_ID, query, req, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});
