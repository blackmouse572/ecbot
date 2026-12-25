import {
    ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE,
    FACEBOOK_SUBSCRIPTION_FIELD,
} from '@app/common/enums/facebook.enum';
import { FacebookPageResponseDto } from '@app/common/facebook/dtos/facebook-page.response.dto';
import { FacebookWebhookService } from '@app/common/facebook/services/facebook-webhook.service';
import { HelperEncryptionService } from '@app/common/helper/services/helper.encryption.service';
import { InstagramOAuthService } from '@app/common/instagram/services/instagram-oauth.service';
import { TelegramOAuthService } from '@app/common/telegram/services/telegram-oauth.service';
import {
    ENUM_ACCOUNT_STATUS,
    ENUM_ACCOUNT_TYPE,
} from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';
import {
    IMaintenanceAccountWebhookResubscribeCounts,
    IMaintenanceScript,
} from '../interfaces/maintenance.interface';

/**
 * A Page, Instagram account or Telegram bot keeps the webhook fields it was
 * subscribed with when it was connected. Run this after adding a field
 * (messaging_referrals for link codes and ads, my_chat_member for the channel a
 * Telegram bot posts in) so accounts connected earlier get it too. Safe to
 * repeat.
 */
@Injectable()
export class MaintenanceAccountWebhookResubscribeScript implements IMaintenanceScript {
    readonly key = ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE;
    readonly supportsDryRun = false;
    private readonly logger = new Logger(
        MaintenanceAccountWebhookResubscribeScript.name
    );

    constructor(
        private readonly em: EntityManager,
        private readonly accountRepository: AccountRepository,
        private readonly helperEncryption: HelperEncryptionService,
        private readonly facebookWebhookService: FacebookWebhookService,
        private readonly instagramOAuthService: InstagramOAuthService,
        private readonly telegramOAuthService: TelegramOAuthService
    ) {}

    async run(): Promise<IMaintenanceAccountWebhookResubscribeCounts> {
        const counts = { subscribed: 0, failed: 0 };
        const accounts = await this.accountRepository.find<AccountEntity>(
            {
                type: {
                    $in: [
                        ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                        ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE,
                        ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
                    ],
                },
                status: ENUM_ACCOUNT_STATUS.ACTIVE,
                deletedAt: null,
            },
            { em: this.em.fork() }
        );

        // Messenger sends a field only when the app-level page subscription
        // has it too, and only a new Page connect refreshes that list.
        if (accounts.some(a => a.type === ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE)) {
            await this.facebookWebhookService.registerWebhook({
                object: ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE.PAGE,
                fields: FACEBOOK_SUBSCRIPTION_FIELD[
                    ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE.PAGE
                ],
            });
        }

        for (const account of accounts) {
            const ok = await this.subscribe(account).catch((error: Error) => {
                this.logger.error(
                    `webhook resubscribe failed for ${account.type} ${account.externalId}`,
                    error.message
                );

                return false;
            });
            counts[ok ? 'subscribed' : 'failed']++;
        }

        return counts;
    }

    private async subscribe(account: AccountEntity): Promise<boolean> {
        const token = this.helperEncryption.envelopeDecrypt(
            account.accessToken
        );

        if (account.type === ENUM_ACCOUNT_TYPE.TELEGRAM_BOT) {
            return this.telegramOAuthService.registerWebhook(
                token,
                account.externalId
            );
        }

        if (account.type === ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE) {
            await this.instagramOAuthService.subscribeWebhooks(token);

            return true;
        }

        // SAFETY: subscribePageWebhook reads only the Page id and its token.
        const page = {
            id: account.externalId,
            access_token: token,
        } as FacebookPageResponseDto;

        return this.facebookWebhookService.subscribePageWebhook(
            [page],
            FACEBOOK_SUBSCRIPTION_FIELD[ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE.PAGE]
        );
    }
}
