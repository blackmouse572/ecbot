import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { isWechatAccount } from '@app/modules/account/interfaces/account-config.interface';
import { AccountService } from '@app/modules/account/services/account.service';
import {
    Controller,
    Get,
    Param,
    Post,
    Query,
    Req,
    Res,
    type RawBodyRequest,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type {
    Request as ExpressRequest,
    Response as ExpressResponse,
} from 'express';
import {
    decryptWechatMessage,
    isWechatSignature,
} from '../adapters/wechat/wechat-crypto.util';
import { parseWechatXml } from '../adapters/wechat/wechat-xml.util';
import { ENUM_INBOUND_DROP } from '../constants/inbound-drop.constant';
import { InboundDropReporterService } from '../services/inbound-drop-reporter.service';
import { InboundInboxService } from '../services/inbound-inbox.service';
import { PlatformAdapterRegistry } from '../services/platform-adapter.registry';

/** WeChat takes "success" (or an empty body) as "received, no reply here";
 *  anything else shows the customer an error. */
const ACK = 'success';

interface IWechatQuery {
    signature?: string;
    msg_signature?: string;
    timestamp?: string;
    nonce?: string;
    echostr?: string;
    encrypt_type?: string;
}

/**
 * Server URL of a WeChat Official Account: `/webhooks/wechat/:appId`.
 *
 * Each account has its own Token (and EncodingAESKey), so the app id in the
 * URL picks the account before anything is checked. Only safe mode is taken:
 * in plain mode the signature covers the timestamp and nonce, not the body.
 * Receipt-before-ACK (ADR-0008) as on the shared route.
 */
@ApiTags('modules.public.webhooks')
@Controller({ version: '1', path: '/webhooks/wechat' })
export class WechatWebhookPublicController {
    constructor(
        private readonly accountService: AccountService,
        private readonly registry: PlatformAdapterRegistry,
        private readonly inbox: InboundInboxService,
        private readonly drops: InboundDropReporterService
    ) {}

    /** WeChat checks the server URL when the shop saves it. */
    @Get(':appId')
    async verify(
        @Param('appId') appId: string,
        @Query() q: IWechatQuery,
        @Res() res: ExpressResponse
    ): Promise<void> {
        const secrets = await this.secrets(appId);
        if (
            !secrets ||
            !q.echostr ||
            !isWechatSignature(q.signature, [
                secrets.token,
                q.timestamp,
                q.nonce,
            ])
        ) {
            res.status(403).send('Invalid signature');
            return;
        }
        res.type('text/plain').status(200).send(q.echostr);
    }

    @Post(':appId')
    async receive(
        @Param('appId') appId: string,
        @Query() q: IWechatQuery,
        @Req() req: RawBodyRequest<ExpressRequest>,
        @Res() res: ExpressResponse
    ): Promise<void> {
        const platform = ENUM_ACCOUNT_TYPE.WECHAT_OA;
        const secrets = await this.secrets(appId);
        if (!secrets) {
            await this.drops.report({
                reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
                platform,
                accountKey: appId,
            });
            // Stops WeChat retrying a message nobody can take.
            res.status(200).send(ACK);
            return;
        }

        const encrypted = parseWechatXml(
            req.rawBody?.toString('utf8') ?? ''
        ).Encrypt;
        let xml: string | undefined;
        if (
            q.encrypt_type === 'aes' &&
            isWechatSignature(q.msg_signature, [
                secrets.token,
                q.timestamp,
                q.nonce,
                encrypted,
            ])
        ) {
            try {
                xml = decryptWechatMessage(
                    encrypted!,
                    secrets.encodingAesKey,
                    appId
                );
            } catch {
                xml = undefined;
            }
        }
        if (!xml) {
            await this.drops.report({
                reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
                platform,
                accountKey: appId,
            });
            res.status(403).send('Invalid signature');
            return;
        }

        const events = this.registry
            .get(platform)
            .parse(xml)
            .map(event => ({
                ...event,
                accountKey: appId,
                // Message ids are only unique within one Official Account.
                dedupeKey: `${appId}:${event.dedupeKey ?? event.externalMessageId}`,
            }));

        let current: (typeof events)[number] | undefined;
        try {
            for (const event of events) {
                current = event;
                await this.inbox.accept(platform, event);
            }
        } catch (err) {
            await this.drops.report({
                reason: ENUM_INBOUND_DROP.ENQUEUE_FAILED,
                level: 'error',
                platform,
                accountKey: appId,
                externalMessageId: current?.externalMessageId,
                detail: (err as Error).message,
            });
            // WeChat retries a call that got no answer.
            res.status(500).send('Enqueue failed');
            return;
        }
        res.status(200).send(ACK);
    }

    private async secrets(
        appId: string
    ): Promise<{ token: string; encodingAesKey: string } | null> {
        const account = await this.accountService.findOne({
            externalId: appId,
            type: ENUM_ACCOUNT_TYPE.WECHAT_OA,
        });
        if (!account || !isWechatAccount(account)) return null;
        return {
            token: this.accountService.decryptToken(account.config.token),
            encodingAesKey: this.accountService.decryptToken(
                account.config.encodingAesKey
            ),
        };
    }
}
