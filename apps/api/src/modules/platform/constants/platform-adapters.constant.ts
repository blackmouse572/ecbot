import { ApiChannelPlatformAdapter } from '../adapters/api-channel/api-channel.platform-adapter';
import { KakaoPlatformAdapter } from '../adapters/kakao/kakao.platform-adapter';
import { InstagramPlatformAdapter } from '../adapters/instagram/instagram.platform-adapter';
import { MessengerPlatformAdapter } from '../adapters/messenger/messenger.platform-adapter';
import { ShopeePlatformAdapter } from '../adapters/shopee/shopee.platform-adapter';
import { TelegramPlatformAdapter } from '../adapters/telegram/telegram.platform-adapter';
import { ThreadsPlatformAdapter } from '../adapters/threads/threads.platform-adapter';
import { TiktokPlatformAdapter } from '../adapters/tiktok/tiktok.platform-adapter';
import { WebsitePlatformAdapter } from '../adapters/website/website.platform-adapter';
import { WechatPlatformAdapter } from '../adapters/wechat/wechat.platform-adapter';
import { WhatsAppPlatformAdapter } from '../adapters/whatsapp/whatsapp.platform-adapter';
import { ZaloPlatformAdapter } from '../adapters/zalo/zalo.platform-adapter';

/**
 * Every registered channel adapter: the single list platform.module wires
 * (and specs walk, so each one is checked, e.g. its reply shape).
 */
export const PLATFORM_ADAPTERS = [
    MessengerPlatformAdapter,
    ZaloPlatformAdapter,
    InstagramPlatformAdapter,
    TiktokPlatformAdapter,
    ShopeePlatformAdapter,
    TelegramPlatformAdapter,
    WhatsAppPlatformAdapter,
    ThreadsPlatformAdapter,
    WechatPlatformAdapter,
    KakaoPlatformAdapter,
    ApiChannelPlatformAdapter,
    WebsitePlatformAdapter,
];
