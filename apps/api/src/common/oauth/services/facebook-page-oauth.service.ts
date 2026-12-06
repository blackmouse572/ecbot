import {
    ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE,
    FACEBOOK_SUBSCRIPTION_FIELD,
} from '@app/common/enums/facebook.enum';
import {
    IOAuthPlatformService,
    IOAuthTokenResult,
} from '@app/common/oauth/interfaces/oauth-platform.interface';
import { HttpService } from '@nestjs/axios';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * A Facebook Page channel. Pages are linked through the Facebook login
 * (`FacebookOAuthAdapterService`) and their tokens do not expire, so only the
 * unlink and restore hooks do anything: Meta keeps sending a Page's events
 * until our app is removed from it.
 */
@Injectable()
export class FacebookPageOAuthService implements IOAuthPlatformService {
    private readonly logger = new Logger(FacebookPageOAuthService.name);
    private readonly baseGraphApiUrl: string;

    constructor(
        private readonly httpService: HttpService,
        configService: ConfigService
    ) {
        const version = configService.get<string>(
            'facebook.graphApiVersion',
            'v23.0'
        );
        this.baseGraphApiUrl = `https://graph.facebook.com/${version}`;
    }

    getTokenAndProfile(_code: string): Promise<IOAuthTokenResult> {
        return Promise.reject(this.linkedThroughLogin());
    }

    refreshCredentials(_accessToken: string): Promise<IOAuthTokenResult> {
        return Promise.reject(this.linkedThroughLogin());
    }

    /** With a Page token, `me` is the Page. */
    async onUnlink(pageToken: string): Promise<void> {
        try {
            await this.httpService.axiosRef.delete(
                `${this.baseGraphApiUrl}/me/subscribed_apps`,
                { params: { access_token: pageToken } }
            );
        } catch (error: unknown) {
            this.logger.warn(
                `Facebook Page unsubscribe failed: ${
                    error instanceof Error ? error.message : String(error)
                }`
            );
        }
    }

    async onRestore(pageToken: string, pageId: string): Promise<void> {
        const response = await this.httpService.axiosRef.post(
            `${this.baseGraphApiUrl}/${pageId}/subscribed_apps`,
            null,
            {
                params: {
                    access_token: pageToken,
                    subscribed_fields:
                        FACEBOOK_SUBSCRIPTION_FIELD[
                            ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE.PAGE
                        ].join(','),
                },
            }
        );
        if (response?.data?.success === false) {
            throw new Error(`Facebook refused to subscribe Page ${pageId}`);
        }
    }

    private linkedThroughLogin(): BadRequestException {
        return new BadRequestException(
            'A Facebook Page is linked through its Facebook login'
        );
    }
}
