import {
    IOAuthPlatformService,
    IOAuthTokenResult,
} from '@app/common/oauth/interfaces/oauth-platform.interface';
import { WECHAT_IP_NOT_WHITELISTED_CODES } from '@app/modules/platform/adapters/wechat/wechat.types';
import { HttpService } from '@nestjs/axios';
import {
    Injectable,
    ServiceUnavailableException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** What the shop types to connect: the Official Account's developer ID. */
export interface IWechatCredentials {
    appId: string;
    appSecret: string;
    name: string;
}

interface WechatTokenResponse {
    access_token?: string;
    errcode?: number;
    errmsg?: string;
}

/**
 * Links a WeChat Official Account from its AppID and AppSecret. There is no
 * OAuth: the "code" is the credentials, checked by asking WeChat for a
 * token, which also fails when Ecbot's IP is not on the account's whitelist.
 * The AppSecret is the stored credential; the adapter keeps tokens in cache.
 */
@Injectable()
export class WechatOAuthService implements IOAuthPlatformService {
    private readonly apiUrl: string;

    constructor(
        config: ConfigService,
        private readonly http: HttpService
    ) {
        this.apiUrl =
            config.get<string>('wechat.apiUrl') || 'https://api.weixin.qq.com';
    }

    /** `code` is the JSON of {@link IWechatCredentials}. */
    async getTokenAndProfile(code: string): Promise<IOAuthTokenResult> {
        const { appId, appSecret, name } = JSON.parse(
            code
        ) as IWechatCredentials;
        await this.check(appId, appSecret);
        return { accessToken: appSecret, externalId: appId, name };
    }

    async refreshCredentials(accessToken: string): Promise<IOAuthTokenResult> {
        // An AppSecret does not expire; nothing to refresh.
        return { accessToken, externalId: '', name: '' };
    }

    private async check(appId: string, secret: string): Promise<void> {
        let res: WechatTokenResponse;
        try {
            res = (
                await this.http.axiosRef.post<WechatTokenResponse>(
                    `${this.apiUrl}/cgi-bin/stable_token`,
                    {
                        grant_type: 'client_credential',
                        appid: appId,
                        secret,
                        force_refresh: false,
                    }
                )
            ).data;
        } catch {
            throw new ServiceUnavailableException({
                message: 'wechat.error.unreachable',
            });
        }
        if (!res.access_token) {
            throw new UnprocessableEntityException({
                message: WECHAT_IP_NOT_WHITELISTED_CODES.has(res.errcode ?? 0)
                    ? 'wechat.error.ipNotWhitelisted'
                    : 'wechat.error.credentials',
                description: `${res.errcode}: ${res.errmsg}`,
            });
        }
    }
}
