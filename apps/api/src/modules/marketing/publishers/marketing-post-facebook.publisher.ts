import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountService } from '@app/modules/account/services/account.service';
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';
import {
    IMarketingPostContent,
    IMarketingPostPublished,
    IMarketingPostPublisher,
} from '../interfaces/marketing-post.interface';
import { metaPublishError } from '../utils/marketing-post-publish-error.util';

const GRAPH_URL = 'https://graph.facebook.com';
const DEFAULT_API_VERSION = 'v21.0';

/**
 * Posts on a Facebook Page with the Page's own token (needs
 * pages_manage_posts, asked by Bật đăng bài). Text only goes to /feed, one
 * picture to /photos, several pictures are uploaded unpublished and attached.
 */
@Injectable()
export class MarketingPostFacebookPublisher implements IMarketingPostPublisher {
    readonly platform = ENUM_MARKETING_POST_PLATFORM.FACEBOOK;
    private readonly version: string;

    constructor(
        private readonly httpService: HttpService,
        private readonly accountService: AccountService,
        config: ConfigService
    ) {
        this.version =
            config.get<string>('facebook.graphApiVersion') ??
            DEFAULT_API_VERSION;
    }

    async publish(
        account: AccountEntity,
        { text, imageUrls }: IMarketingPostContent
    ): Promise<IMarketingPostPublished> {
        try {
            const pageId = account.externalId;
            if (imageUrls.length === 1) {
                const photo = await this.post<{ id: string; post_id?: string }>(
                    account,
                    `${pageId}/photos`,
                    { url: imageUrls[0], caption: text }
                );
                return this.result(photo.post_id ?? photo.id);
            }
            const attached: Record<string, string> = {};
            for (const [i, url] of imageUrls.entries()) {
                const photo = await this.post<{ id: string }>(
                    account,
                    `${pageId}/photos`,
                    { url, published: 'false' }
                );
                attached[`attached_media[${i}]`] = JSON.stringify({
                    media_fbid: photo.id,
                });
            }
            const feed = await this.post<{ id: string }>(
                account,
                `${pageId}/feed`,
                { message: text, ...attached }
            );
            return this.result(feed.id);
        } catch (error: unknown) {
            throw metaPublishError(error, 'Facebook');
        }
    }

    private result(id: string): IMarketingPostPublished {
        return { remoteId: id, permalink: `https://www.facebook.com/${id}` };
    }

    private async post<T>(
        account: AccountEntity,
        edge: string,
        params: Record<string, string>
    ): Promise<T> {
        const { data } = await this.httpService.axiosRef.post<T>(
            `${GRAPH_URL}/${this.version}/${edge}`,
            // Form body, so the token stays out of URLs and access logs.
            new URLSearchParams({
                ...params,
                access_token: this.accountService.decryptToken(
                    account.accessToken
                ),
            })
        );
        return data;
    }
}
