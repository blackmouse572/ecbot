import { isTelegramPostAccount } from '@app/modules/account/interfaces/account-config.interface';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountService } from '@app/modules/account/services/account.service';
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    ENUM_MARKETING_POST_ERROR,
    ENUM_MARKETING_POST_PLATFORM,
} from '../enums/marketing-post.enum';
import {
    IMarketingPostContent,
    IMarketingPostPublished,
    IMarketingPostPublisher,
} from '../interfaces/marketing-post.interface';
import {
    MarketingPostPublishError,
    telegramPublishError,
} from '../utils/marketing-post-publish-error.util';

/** Telegram caps a picture caption at 1024 characters. */
const CAPTION_LIMIT = 1024;

/**
 * Posts in the Telegram channel the bot was added to as an admin. Text alone,
 * one picture with its caption, or an album. A text too long for a caption
 * goes as its own message after the pictures.
 */
@Injectable()
export class MarketingPostTelegramPublisher implements IMarketingPostPublisher {
    readonly platform = ENUM_MARKETING_POST_PLATFORM.TELEGRAM;
    private readonly apiUrl: string;

    constructor(
        private readonly httpService: HttpService,
        private readonly accountService: AccountService,
        config: ConfigService
    ) {
        this.apiUrl =
            config.get<string>('telegram.apiUrl') ?? 'https://api.telegram.org';
    }

    async publish(
        account: AccountEntity,
        { text, imageUrls }: IMarketingPostContent
    ): Promise<IMarketingPostPublished> {
        if (!isTelegramPostAccount(account)) {
            throw new MarketingPostPublishError(
                ENUM_MARKETING_POST_ERROR.CHANNEL_NOT_SET,
                'Telegram: choose the channel this bot posts in.'
            );
        }
        const { postChatId: chat_id, postChatUsername } = account.config;
        const caption = text.length <= CAPTION_LIMIT ? text : undefined;
        try {
            let firstId: number;
            if (!imageUrls.length) {
                firstId = (
                    await this.call<{ message_id: number }>(
                        account,
                        'sendMessage',
                        { chat_id, text }
                    )
                ).message_id;
            } else if (imageUrls.length === 1) {
                firstId = (
                    await this.call<{ message_id: number }>(
                        account,
                        'sendPhoto',
                        { chat_id, photo: imageUrls[0], caption }
                    )
                ).message_id;
            } else {
                const sent = await this.call<{ message_id: number }[]>(
                    account,
                    'sendMediaGroup',
                    {
                        chat_id,
                        media: imageUrls.map((media, i) => ({
                            type: 'photo',
                            media,
                            ...(i === 0 && caption ? { caption } : {}),
                        })),
                    }
                );
                firstId = sent[0].message_id;
            }
            if (imageUrls.length && !caption) {
                await this.call(account, 'sendMessage', { chat_id, text });
            }
            return {
                remoteId: String(firstId),
                permalink: postChatUsername
                    ? `https://t.me/${postChatUsername}/${firstId}`
                    : null,
            };
        } catch (error: unknown) {
            throw telegramPublishError(error);
        }
    }

    private async call<T = unknown>(
        account: AccountEntity,
        method: string,
        body: Record<string, unknown>
    ): Promise<T> {
        const token = this.accountService.decryptToken(account.accessToken);
        const { data } = await this.httpService.axiosRef.post<{ result: T }>(
            `${this.apiUrl}/bot${token}/${method}`,
            body
        );
        return data.result;
    }
}
