import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { isKakaoAccount } from '@app/modules/account/interfaces/account-config.interface';
import { AccountService } from '@app/modules/account/services/account.service';
import {
    Controller,
    Param,
    Post,
    Req,
    Res,
    type RawBodyRequest,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createHash, timingSafeEqual } from 'crypto';
import type {
    Request as ExpressRequest,
    Response as ExpressResponse,
} from 'express';
import { KakaoPlatformAdapter } from '../adapters/kakao/kakao.platform-adapter';
import {
    KAKAO_NO_CALLBACK_REPLY,
    KAKAO_USE_CALLBACK,
} from '../adapters/kakao/kakao.types';
import { ENUM_INBOUND_DROP } from '../constants/inbound-drop.constant';
import { InboundDropReporterService } from '../services/inbound-drop-reporter.service';
import { InboundInboxService } from '../services/inbound-inbox.service';
import { PlatformAdapterRegistry } from '../services/platform-adapter.registry';

/**
 * Skill URL of a KakaoTalk Channel's chatbot:
 * `/webhooks/kakao/:accountKey/:secret`, pasted into Kakao's chatbot admin.
 *
 * Kakao waits 5 seconds for a skill. The message is made durable, its
 * callback held for the reply, and the skill answers "use callback" at once;
 * the bot reply follows through the callback (KakaoPlatformAdapter.doSend).
 * Kakao signs nothing, so the secret in the URL is the only check.
 */
@ApiTags('modules.public.webhooks')
@Controller({ version: '1', path: '/webhooks/kakao' })
export class KakaoSkillPublicController {
    constructor(
        private readonly accountService: AccountService,
        private readonly registry: PlatformAdapterRegistry,
        private readonly inbox: InboundInboxService,
        private readonly drops: InboundDropReporterService
    ) {}

    @Post(':accountKey/:secret')
    async receive(
        @Param('accountKey') accountKey: string,
        @Param('secret') secret: string,
        @Req() req: RawBodyRequest<ExpressRequest>,
        @Res() res: ExpressResponse
    ): Promise<void> {
        const platform = ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL;
        const account = await this.accountService.findOne({
            externalId: accountKey,
            type: platform,
        });
        if (!account || !isKakaoAccount(account)) {
            await this.drops.report({
                reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
                platform,
                accountKey,
            });
            res.status(404).send('Not Found');
            return;
        }
        const expected = this.accountService.decryptToken(
            account.config.skillSecret
        );
        if (!sameSecret(secret, expected)) {
            await this.drops.report({
                reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
                platform,
                accountKey,
            });
            res.status(403).send('Invalid secret');
            return;
        }

        const rawBody = req.rawBody?.toString('utf8') ?? '';
        const adapter = this.registry.get(platform) as KakaoPlatformAdapter;
        const [event] = adapter.parse(rawBody).map(e => ({
            ...e,
            accountKey,
            dedupeKey: `${accountKey}:${e.dedupeKey}`,
        }));
        if (!event) {
            res.status(400).send('Not a skill request');
            return;
        }

        const requested = KakaoPlatformAdapter.requestedCallbackUrl(rawBody);
        const callbackUrl = KakaoPlatformAdapter.callbackUrl(rawBody);
        try {
            // Held before the turn is queued, so the reply finds it.
            if (callbackUrl) {
                await adapter.holdCallback(
                    account,
                    event.senderId,
                    callbackUrl
                );
            }
            // No callback, no way to answer (Kakao has no push): staff
            // still see the message, but no AI reply is made or charged.
            await this.inbox.accept(
                platform,
                callbackUrl ? event : { ...event, unanswerable: true }
            );
        } catch (err) {
            await this.drops.report({
                reason: ENUM_INBOUND_DROP.ENQUEUE_FAILED,
                level: 'error',
                platform,
                accountKey,
                externalMessageId: event.externalMessageId,
                detail: (err as Error).message,
            });
            res.status(500).send('Enqueue failed');
            return;
        }

        if (!callbackUrl) {
            // A callback outside https *.kakao.com is refused rather than
            // called; if Kakao moves its callback host, this says so.
            await this.drops.report(
                requested
                    ? {
                          reason: ENUM_INBOUND_DROP.KAKAO_CALLBACK_INVALID,
                          level: 'error',
                          platform,
                          accountKey,
                          accountId: account.id,
                          detail: callbackHost(requested),
                      }
                    : {
                          reason: ENUM_INBOUND_DROP.KAKAO_CALLBACK_OFF,
                          platform,
                          accountKey,
                          accountId: account.id,
                      }
            );
            res.status(200).json(KAKAO_NO_CALLBACK_REPLY);
            return;
        }
        res.status(200).json(KAKAO_USE_CALLBACK);
    }
}

function sameSecret(given: string, expected: string): boolean {
    if (!given || !expected) return false;
    const a = createHash('sha256').update(given).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
}

/** The callback's origin only: its path carries Kakao's one-use token. */
function callbackHost(url: string): string {
    try {
        return new URL(url).origin;
    } catch {
        return 'unparseable callback URL';
    }
}
