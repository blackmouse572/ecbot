import { ENUM_ACCOUNT_TYPE } from '../../../src/modules/account/enums/account.enum';
import { PlatformWebhookPublicController } from '../../../src/modules/platform/controllers/platform-webhook.public.controller';
import { ENUM_INBOUND_DROP } from '../../../src/modules/platform/constants/inbound-drop.constant';
import { reportInboundDrop } from '../../../src/modules/platform/utils/inbound-drop.util';

jest.mock('../../../src/modules/platform/utils/inbound-drop.util', () => ({
    reportInboundDrop: jest.fn(),
}));

function mockRes() {
    return {
        type: jest.fn().mockReturnThis(),
        status: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis(),
    };
}

function mockReq() {
    return {
        ip: '127.0.0.1',
        originalUrl:
            '/v1/webhooks/messenger?hub.mode=subscribe&hub.verify_token=v&hub.challenge=123456',
        method: 'GET',
        protocol: 'https',
        headers: {},
        get: () => 'example.com',
    } as any;
}

describe('PlatformWebhookPublicController.verify', () => {
    it("sets Content-Type to text/plain before echoing the platform's hub.challenge", async () => {
        const verifyChallenge = jest.fn(
            () => new Response('123456', { status: 200 })
        );
        const registry = {
            has: jest.fn(() => true),
            get: jest.fn(() => ({
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                verifyChallenge,
            })),
        };
        const controller = new PlatformWebhookPublicController(
            registry as any,
            {} as any
        );
        const res = mockRes();

        await controller.verify('messenger', mockReq(), res as any);

        expect(res.type).toHaveBeenCalledWith('text/plain');
        expect(res.send).toHaveBeenCalledWith('123456');
        const typeOrder = res.type.mock.invocationCallOrder[0];
        const sendOrder = res.send.mock.invocationCallOrder[0];
        expect(typeOrder).toBeLessThan(sendOrder);
    });
});

describe('PlatformWebhookPublicController.receive, drops', () => {
    const postReq = () =>
        ({ ...mockReq(), method: 'POST', rawBody: Buffer.from('{}') }) as any;

    function controllerWith(adapter: object, inbox: object) {
        const registry = {
            has: jest.fn(() => true),
            get: jest.fn(() => ({
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                ...adapter,
            })),
        };
        return new PlatformWebhookPublicController(
            registry as any,
            inbox as any
        );
    }

    beforeEach(() => jest.clearAllMocks());

    it('reports a rejected signature', async () => {
        const controller = controllerWith(
            { verifySignature: jest.fn(() => false) },
            {}
        );
        const res = mockRes();

        await controller.receive('messenger', postReq(), res as any);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(reportInboundDrop).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
                platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            })
        );
    });

    it('reports a failed enqueue as an error with the message id', async () => {
        const controller = controllerWith(
            {
                verifySignature: jest.fn(() => true),
                parse: jest.fn(() => [
                    { accountKey: 'page-1', externalMessageId: 'm_1' },
                ]),
            },
            { accept: jest.fn().mockRejectedValue(new Error('boom')) }
        );
        const res = mockRes();

        await controller.receive('messenger', postReq(), res as any);

        expect(res.status).toHaveBeenCalledWith(500);
        expect(reportInboundDrop).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                reason: ENUM_INBOUND_DROP.ENQUEUE_FAILED,
                level: 'error',
                accountKey: 'page-1',
                externalMessageId: 'm_1',
                detail: 'boom',
            })
        );
    });
});
