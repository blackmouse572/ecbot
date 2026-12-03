import { ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Transform, Type } from 'class-transformer';
import { ENUM_ACCOUNT_TYPE } from '../../enums/account.enum';
import {
    ApiChannelConfig,
    TelegramBotConfig,
    WebsiteWidgetConfig,
} from '../../interfaces/account-config.interface';
import { AccountEntity } from '../../repository/entities/account.entity';
import { AccountGetResponseDto } from './account.get.response.dto';
import { AccountHistoryImportResponseDto } from './account.history-import.response.dto';
import { AccountTelegramPostChatResponseDto } from './account.telegram-post-chat.response.dto';

/**
 * `config` is a union discriminated by `type`. Read it only for the channel
 * kind that owns the key, so a widget never surfaces an API-channel field.
 */
function configOf<T>(account: AccountEntity, type: ENUM_ACCOUNT_TYPE): T {
    return account.type === type ? (account.config as T) : undefined;
}

export class AccountGetDetailResponseDto extends AccountGetResponseDto {
    @ApiPropertyOptional({
        description:
            'Platform-facing account key — identifies this channel in the `accountKey` field of an inbound message. Only present for eccho-issued channels (API_CHANNEL, WEBSITE_WIDGET).',
        example: '2c3f0b6e-3a1d-4a2c-9f9d-2a1e5c7b41aa',
    })
    @Expose({ name: 'externalId' })
    accountKey?: string;

    @ApiPropertyOptional({
        description: 'Where bot replies are POSTed. API_CHANNEL only.',
        example: 'https://partner.example.com/eccho/replies',
    })
    @Expose()
    @Transform(
        ({ obj }: { obj: AccountEntity }) =>
            configOf<ApiChannelConfig>(obj, ENUM_ACCOUNT_TYPE.API_CHANNEL)
                ?.callbackUrl
    )
    callbackUrl?: string;

    @ApiPropertyOptional({
        description:
            'Origins allowed to embed the widget. WEBSITE_WIDGET only.',
        example: ['https://shop.example.com'],
        isArray: true,
        type: String,
    })
    @Expose()
    @Transform(
        ({ obj }: { obj: AccountEntity }) =>
            configOf<WebsiteWidgetConfig>(obj, ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET)
                ?.allowedOrigins
    )
    allowedOrigins?: string[];

    @ApiPropertyOptional({
        description:
            "The business's own privacy policy, linked from the widget. WEBSITE_WIDGET only.",
        example: 'https://shop.example.com/privacy',
    })
    @Expose()
    @Transform(
        ({ obj }: { obj: AccountEntity }) =>
            configOf<WebsiteWidgetConfig>(obj, ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET)
                ?.privacyPolicyUrl
    )
    privacyPolicyUrl?: string;

    @ApiPropertyOptional({
        description:
            'The channel the bot posts Bài đăng in. TELEGRAM_BOT only; empty until the bot is an admin of a channel.',
        example: '-1001234567890',
    })
    @Expose()
    @Transform(
        ({ obj }: { obj: AccountEntity }) =>
            configOf<TelegramBotConfig>(obj, ENUM_ACCOUNT_TYPE.TELEGRAM_BOT)
                ?.postChatId
    )
    telegramPostChatId?: string;

    @ApiPropertyOptional({
        description:
            'Channels the bot can post in, to choose from. TELEGRAM_BOT only: the shop adds the bot as an admin of a channel and it appears here.',
        type: [AccountTelegramPostChatResponseDto],
    })
    @Expose()
    @Transform(({ obj }: { obj: AccountEntity }) => {
        if (obj.type !== ENUM_ACCOUNT_TYPE.TELEGRAM_BOT) return undefined;
        const chats =
            configOf<TelegramBotConfig>(obj, ENUM_ACCOUNT_TYPE.TELEGRAM_BOT)
                ?.postChats ?? [];
        return chats
            .filter(c => c.canPost)
            .map(({ id, title, username }) => ({ id, title, username }));
    })
    telegramPostChats?: AccountTelegramPostChatResponseDto[];

    @ApiPropertyOptional({
        description:
            'Import of old messages chosen when the channel was connected; null when there is none',
        type: AccountHistoryImportResponseDto,
        nullable: true,
    })
    @Expose()
    @Type(() => AccountHistoryImportResponseDto)
    historyImport?: AccountHistoryImportResponseDto | null;
}
