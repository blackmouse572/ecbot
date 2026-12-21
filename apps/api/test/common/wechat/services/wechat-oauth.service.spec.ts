import {
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { WechatOAuthService } from '../../../../src/common/wechat/services/wechat-oauth.service';

const API = 'https://api.weixin.qq.com';

function makeService() {
    const post = jest.fn();
    const service = new WechatOAuthService(
        {
            get: (k: string) => (k === 'wechat.apiUrl' ? API : undefined),
        } as any,
        { axiosRef: { post } } as any
    );
    return { service, post };
}

const code = JSON.stringify({
    appId: 'wx123',
    appSecret: 'SECRET',
    name: 'Moc WeChat',
});

describe('WechatOAuthService.getTokenAndProfile', () => {
    it('checks the AppSecret with WeChat and stores it as the credential', async () => {
        const { service, post } = makeService();
        post.mockResolvedValue({ data: { access_token: 'AT' } });

        await expect(service.getTokenAndProfile(code)).resolves.toEqual({
            accessToken: 'SECRET',
            externalId: 'wx123',
            name: 'Moc WeChat',
        });
        expect(post).toHaveBeenCalledWith(`${API}/cgi-bin/stable_token`, {
            grant_type: 'client_credential',
            appid: 'wx123',
            secret: 'SECRET',
            force_refresh: false,
        });
    });

    it.each([40164, 61004])(
        'says the IP is not whitelisted on %s',
        async errcode => {
            const { service, post } = makeService();
            post.mockResolvedValue({ data: { errcode, errmsg: 'invalid ip' } });

            const err = await service.getTokenAndProfile(code).catch(e => e);
            expect(err).toBeInstanceOf(UnprocessableEntityException);
            expect(err.getResponse()).toMatchObject({
                message: 'wechat.error.ipNotWhitelisted',
            });
        }
    );

    it('says the credentials were refused on any other error code', async () => {
        const { service, post } = makeService();
        post.mockResolvedValue({
            data: { errcode: 40125, errmsg: 'invalid appsecret' },
        });

        const err = await service.getTokenAndProfile(code).catch(e => e);
        expect(err).toBeInstanceOf(UnprocessableEntityException);
        expect(err.getResponse()).toMatchObject({
            message: 'wechat.error.credentials',
        });
    });

    it('says WeChat could not be reached when the call throws', async () => {
        const { service, post } = makeService();
        post.mockRejectedValue(new Error('ECONNRESET'));

        const err = await service.getTokenAndProfile(code).catch(e => e);
        expect(err).toBeInstanceOf(ServiceUnavailableException);
        expect(err.getResponse()).toMatchObject({
            message: 'wechat.error.unreachable',
        });
    });
});
