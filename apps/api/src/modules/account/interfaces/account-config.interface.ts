import { AccountEntity } from '../repository/entities/account.entity';
import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';

/**
 * Per-account channel settings, stored in the `accounts.config` jsonb column.
 *
 * The two eccho-issued channels keep their settings here, a Telegram bot
 * keeps the channel it posts marketing posts in, and WeChat and KakaoTalk keep
 * the secrets their webhooks are checked with; OAuth platforms keep their
 * state in `accessToken`/`externalId`. The shape is discriminated by
 * `account.type`, narrowed through the guards below; nothing reads `config`
 * polymorphically, so there is no schema registry. Validation happens where
 * the value is written, in the provision/update DTOs.
 */

export interface ApiChannelConfig {
    /** Where bot replies are POSTed. */
    callbackUrl: string;
    /** HMAC key the third party verifies `x-eccho-signature` with. Envelope-encrypted at rest. */
    signingSecret: string;
}

export interface WidgetTheme {
    primaryColor?: string;
    launcherText?: string;
}

export interface WebsiteWidgetConfig {
    /** Origins allowed to embed the widget, e.g. `https://shop.example.com`. */
    allowedOrigins: string[];
    theme?: WidgetTheme;
    /** The business's own privacy policy, linked from the widget's AI notice. */
    privacyPolicyUrl?: string;
}

/** A channel the bot was made an admin of, as Telegram last reported it. */
export interface TelegramPostChat {
    id: string;
    title?: string;
    username?: string;
    /** Admin with the right to post messages. */
    canPost: boolean;
    /** When Telegram reported it (ISO), so an older report never wins. */
    seenAt: string;
}

/** The Telegram channel a bot posts Bài đăng in, where it is an admin. */
export interface TelegramBotConfig {
    postChatId?: string;
    postChatTitle?: string;
    /** A public channel's @username, for "Xem bài" links. */
    postChatUsername?: string;
    /** Every channel the bot was made an admin of, to choose from. */
    postChats?: TelegramPostChat[];
}

/** A WeChat Official Account in safe mode. Both values envelope-encrypted. */
export interface WechatOaConfig {
    /** The Token in the Official Account's server settings; Ecbot makes it. */
    token: string;
    /** The EncodingAESKey the shop copied from the same settings. */
    encodingAesKey: string;
}

/** A KakaoTalk Channel's chatbot skill. Envelope-encrypted. */
export interface KakaoChannelConfig {
    /** The secret part of the skill URL the shop pastes into Kakao. */
    skillSecret: string;
}

export type AccountConfig =
    | ApiChannelConfig
    | WebsiteWidgetConfig
    | TelegramBotConfig
    | WechatOaConfig
    | KakaoChannelConfig;

export function isApiChannelAccount(
    account: AccountEntity
): account is AccountEntity & { config: ApiChannelConfig } {
    return account.type === ENUM_ACCOUNT_TYPE.API_CHANNEL && !!account.config;
}

export function isWebsiteWidgetAccount(
    account: AccountEntity
): account is AccountEntity & { config: WebsiteWidgetConfig } {
    return (
        account.type === ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET && !!account.config
    );
}

export function isTelegramPostAccount(
    account: AccountEntity
): account is AccountEntity & {
    config: TelegramBotConfig & { postChatId: string };
} {
    return (
        account.type === ENUM_ACCOUNT_TYPE.TELEGRAM_BOT &&
        !!(account.config as TelegramBotConfig | undefined)?.postChatId
    );
}

export function isWechatAccount(
    account: AccountEntity
): account is AccountEntity & { config: WechatOaConfig } {
    return account.type === ENUM_ACCOUNT_TYPE.WECHAT_OA && !!account.config;
}

export function isKakaoAccount(
    account: AccountEntity
): account is AccountEntity & { config: KakaoChannelConfig } {
    return account.type === ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL && !!account.config;
}
