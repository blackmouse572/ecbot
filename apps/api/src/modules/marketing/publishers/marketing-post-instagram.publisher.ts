import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountService } from '@app/modules/account/services/account.service';
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';
import {
    IMarketingPostContent,
    IMarketingPostPublished,
    IMarketingPostPublisher,
} from '../interfaces/marketing-post.interface';
import { metaPublishError } from '../utils/marketing-post-publish-error.util';
import {
    publishOrConfirm,
    sleepMs,
    waitForMediaReady,
} from './marketing-post-meta-media.util';

const GRAPH_URL = 'https://graph.instagram.com/v23.0';

/**
 * Posts on Instagram through the Instagram API with Instagram Login (needs
 * instagram_business_content_publish, asked by Bật đăng bài). A post needs a
 * picture; several make a carousel. Container, wait until ready, publish.
 */
@Injectable()
export class MarketingPostInstagramPublisher implements IMarketingPostPublisher {
    readonly platform = ENUM_MARKETING_POST_PLATFORM.INSTAGRAM;
    constructor(
        private readonly httpService: HttpService,
        private readonly accountService: AccountService
    ) {}

    async publish(
        account: AccountEntity,
        { text, imageUrls }: IMarketingPostContent
    ): Promise<IMarketingPostPublished> {
        try {
            const user = account.externalId;
            let containerId: string;
            if (imageUrls.length === 1) {
                containerId = await this.container(account, {
                    image_url: imageUrls[0],
                    caption: text,
                });
            } else {
                const children: string[] = [];
                for (const url of imageUrls) {
                    children.push(
                        await this.container(account, {
                            image_url: url,
                            is_carousel_item: 'true',
                        })
                    );
                }
                containerId = await this.container(account, {
                    media_type: 'CAROUSEL',
                    children: children.join(','),
                    caption: text,
                });
            }
            const status = async () =>
                (
                    await this.get<{ status_code?: string }>(
                        account,
                        containerId,
                        'status_code'
                    )
                ).status_code;
            await waitForMediaReady(status, ms => this.sleep(ms));
            const published = await publishOrConfirm(
                () =>
                    this.post<{ id: string }>(
                        account,
                        `${user}/media_publish`,
                        {
                            creation_id: containerId,
                        }
                    ),
                containerId,
                status,
                ms => this.sleep(ms)
            );
            if (published.confirmed) return { remoteId: published.id };
            const media = await this.get<{ permalink?: string }>(
                account,
                published.id,
                'permalink'
            ).catch(() => ({ permalink: undefined }));
            return { remoteId: published.id, permalink: media.permalink };
        } catch (error: unknown) {
            throw metaPublishError(error, 'Instagram');
        }
    }

    private async container(
        account: AccountEntity,
        params: Record<string, string>
    ): Promise<string> {
        const { id } = await this.post<{ id: string }>(
            account,
            `${account.externalId}/media`,
            params
        );
        return id;
    }

    private sleep(ms: number): Promise<void> {
        return sleepMs(ms);
    }

    private token(account: AccountEntity): string {
        return this.accountService.decryptToken(account.accessToken);
    }

    private async get<T>(
        account: AccountEntity,
        id: string,
        fields: string
    ): Promise<T> {
        const { data } = await this.httpService.axiosRef.get<T>(
            `${GRAPH_URL}/${id}`,
            { params: { fields, access_token: this.token(account) } }
        );
        return data;
    }

    private async post<T>(
        account: AccountEntity,
        edge: string,
        params: Record<string, string>
    ): Promise<T> {
        const { data } = await this.httpService.axiosRef.post<T>(
            `${GRAPH_URL}/${edge}`,
            new URLSearchParams({
                ...params,
                access_token: this.token(account),
            })
        );
        return data;
    }
}
