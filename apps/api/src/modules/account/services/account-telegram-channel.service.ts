import { PlatformChannelChange } from '@app/modules/platform/interfaces/platform-adapter.interface';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import {
    TelegramBotConfig,
    TelegramPostChat,
} from '../interfaces/account-config.interface';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountRepository } from '../repository/repositories/account.repository';

/**
 * Where a Telegram bot posts Bài đăng. Telegram has no call to list a bot's
 * channels, so the bot learns them from `my_chat_member` updates: the shop
 * makes it an admin of a channel, and the channel shows up here to choose.
 */
@Injectable()
export class AccountTelegramChannelService {
    constructor(private readonly accountRepository: AccountRepository) {}

    /**
     * Keeps what Telegram reported for one channel. The first channel the bot
     * can post in becomes its posting channel; losing the right to post in it
     * moves to another one it can post in, or to none.
     */
    async record(
        botExternalId: string,
        change: PlatformChannelChange,
        at: Date
    ): Promise<void> {
        await this.accountRepository.updateLocked(
            { externalId: botExternalId, type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT },
            account => {
                const config: TelegramBotConfig = {
                    ...(account.config as TelegramBotConfig | null),
                };
                const chats = [...(config.postChats ?? [])];
                const index = chats.findIndex(c => c.id === change.id);
                if (index >= 0 && new Date(chats[index].seenAt) > at) return;

                const chat: TelegramPostChat = {
                    id: change.id,
                    title: change.title,
                    username: change.username,
                    canPost: change.canPost,
                    seenAt: at.toISOString(),
                };
                if (index >= 0) chats[index] = chat;
                else chats.push(chat);
                config.postChats = chats;

                if (config.postChatId === change.id || !config.postChatId) {
                    const next = change.canPost
                        ? chat
                        : chats.find(c => c.canPost && c.id !== change.id);
                    setPostChat(config, next);
                }

                account.config = config;
            }
        );
    }

    /** The shop picks one of the channels the bot can post in. */
    async choose(
        account: AccountEntity,
        chatId: string,
        actionBy: string
    ): Promise<AccountEntity> {
        const updated = await this.accountRepository.updateLocked(
            { id: account.id },
            locked => {
                const config = (locked.config ?? {}) as TelegramBotConfig;
                const chat = config.postChats?.find(
                    c => c.id === chatId && c.canPost
                );
                if (!chat) {
                    throw new BadRequestException({
                        statusCode:
                            ENUM_ACCOUNT_STATUS_CODE_ERROR.TELEGRAM_CHANNEL_NOT_AVAILABLE,
                        message: 'account.error.telegramChannelNotAvailable',
                    });
                }

                const next: TelegramBotConfig = { ...config };
                setPostChat(next, chat);
                locked.config = next;
            },
            actionBy
        );

        return updated ?? account;
    }
}

function setPostChat(
    config: TelegramBotConfig,
    chat: TelegramPostChat | undefined
): void {
    config.postChatId = chat?.id;
    config.postChatTitle = chat?.title;
    config.postChatUsername = chat?.username;
}
