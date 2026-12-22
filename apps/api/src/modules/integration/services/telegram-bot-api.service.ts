import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface ITelegramResponse<T> {
    ok: boolean;
    result?: T;
    description?: string;
    error_code?: number;
}

interface ITelegramBot {
    id: number;
    first_name: string;
    username: string;
}

interface IAxiosLikeError {
    response?: { status?: number; data?: { description?: unknown } };
}

export interface ITelegramInlineButton {
    text: string;
    url: string;
}

/**
 * A Telegram call that failed. Built from the HTTP status and Telegram's own
 * `description` only: an Axios error holds the request URL, which contains the
 * bot token, so the original is never kept, chained or logged.
 */
export class TelegramApiError extends Error {
    constructor(
        /** Undefined when Telegram was never reached. */
        readonly status: number | undefined,
        readonly description: string
    ) {
        super(
            status === undefined
                ? 'Telegram request failed'
                : `Telegram HTTP ${status}${description ? `: ${description}` : ''}`
        );
        this.name = 'TelegramApiError';
    }
}

const MAX_DESCRIPTION_LENGTH = 200;

/** Thin client for the Telegram Bot API; the token never leaves this class. */
@Injectable()
export class TelegramBotApiService {
    private readonly apiUrl: string;

    constructor(
        config: ConfigService,
        private readonly http: HttpService
    ) {
        this.apiUrl =
            config.get<string>('telegram.apiUrl') ?? 'https://api.telegram.org';
    }

    async getMe(
        token: string
    ): Promise<{ id: string; name: string; username: string }> {
        const bot = await this.call<ITelegramBot>(token, 'getMe');

        return {
            id: String(bot.id),
            name: bot.first_name,
            username: bot.username,
        };
    }

    async setWebhook(
        token: string,
        url: string,
        secret: string
    ): Promise<void> {
        await this.call(token, 'setWebhook', {
            url,
            secret_token: secret,
            // Private chats only: no channel or group updates are wanted.
            allowed_updates: ['message', 'my_chat_member'],
        });
    }

    async deleteWebhook(token: string): Promise<void> {
        await this.call(token, 'deleteWebhook');
    }

    async sendMessage(
        token: string,
        chatId: string,
        text: string,
        button?: ITelegramInlineButton
    ): Promise<void> {
        // No parse_mode: titles and messages go out as plain text.
        await this.call(token, 'sendMessage', {
            chat_id: chatId,
            text,
            ...(button && {
                reply_markup: { inline_keyboard: [[button]] },
            }),
        });
    }

    private async call<T>(
        token: string,
        method: string,
        body?: Record<string, unknown>
    ): Promise<T> {
        const url = `${this.apiUrl}/bot${token}/${method}`;

        let data: ITelegramResponse<T>;

        try {
            const res = body
                ? await this.http.axiosRef.post<ITelegramResponse<T>>(url, body)
                : await this.http.axiosRef.post<ITelegramResponse<T>>(url);
            data = res.data;
        } catch (err: unknown) {
            // SAFETY: only status and description are read, each checked below.
            const { response } = err as IAxiosLikeError;

            throw new TelegramApiError(
                response?.status,
                this.clean(response?.data?.description, token)
            );
        }

        if (!data?.ok) {
            throw new TelegramApiError(
                data?.error_code ?? 400,
                this.clean(data?.description, token)
            );
        }

        // SAFETY: Telegram sends `result` with every ok:true answer.
        return data.result as T;
    }

    /** Keeps the token, even a partial echo of it, out of the text. */
    private clean(description: unknown, token: string): string {
        if (typeof description !== 'string') {
            return '';
        }

        return description
            .split(token)
            .join('***')
            .replace(/\d+:[A-Za-z0-9_-]{20,}/g, '***')
            .slice(0, MAX_DESCRIPTION_LENGTH);
    }
}
