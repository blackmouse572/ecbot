import { HelperEncryptionService } from '@app/common/helper/services/helper.encryption.service';
import { IOAuthPlatformService } from '@app/common/oauth/interfaces/oauth-platform.interface';
import { OAuthPlatformFactory } from '@app/common/oauth/oauth-platform.factory';
import { RedisFailoverValueStore } from '@app/common/redis/redis-failover-value.store';
import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { ENUM_APP_STATUS_CODE_ERROR } from 'src/app/enums/app.status-code.enum';
import { ACCOUNT_RESTORE_TTL_SECONDS } from '../constants/account.constant';
import { IAccountRestoreSnapshot } from '../interfaces/account-restore.interface';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountRepository } from '../repository/repositories/account.repository';

const KEY_PREFIX = 'account-restore';

/**
 * Undo for an admin channel delete. Deleting clears the channel's
 * credentials, so `keep` copies them to Redis for a few minutes first and
 * `restore` puts them back on the soft-deleted row. Conversations are gone
 * for good: a restored channel starts with an empty inbox.
 */
@Injectable()
export class AccountRestoreService {
    private readonly logger = new Logger(AccountRestoreService.name);

    constructor(
        private readonly accountRepository: AccountRepository,
        private readonly values: RedisFailoverValueStore,
        private readonly oauthPlatformFactory: OAuthPlatformFactory,
        private readonly helperEncryption: HelperEncryptionService
    ) {}

    /**
     * Call before deleting. Also keeps the channel's Facebook login, which
     * goes with its last Page. While Redis is failing the copy is kept in this
     * instance's memory, so the undo only works on the same instance.
     */
    async keep(account: AccountEntity): Promise<void> {
        const loginId = account.account?.id;
        const login = loginId
            ? await this.accountRepository.findOne({
                  id: loginId,
                  deletedAt: null,
              })
            : null;

        for (const row of [account, login]) {
            if (row) await this.save(row);
        }
    }

    /** Brings back a channel deleted by `keep`'s caller, with its login. */
    async restore(accountId: string): Promise<AccountEntity> {
        const account = await this.accountRepository.findOne(
            { id: accountId },
            // `account` is lazy; without populate the login is never revived.
            { populate: ['account'] }
        );

        if (!account) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        const snapshot = account.deletedAt ? await this.read(accountId) : null;

        // A changed externalId means another workspace connected it since.
        if (!snapshot || snapshot.externalId !== account.externalId) {
            throw new BadRequestException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.UNKNOWN,
                message: 'account.error.restoreExpired',
            });
        }

        const loginId = account.account?.id;
        const login = loginId
            ? await this.accountRepository.findOne({ id: loginId })
            : null;

        if (login?.deletedAt) {
            const loginSnapshot = await this.read(login.id);
            if (loginSnapshot?.externalId === login.externalId) {
                await this.revive(login, loginSnapshot);
            }
        }

        await this.revive(account, snapshot);

        return account;
    }

    private async revive(
        account: AccountEntity,
        snapshot: IAccountRestoreSnapshot
    ): Promise<void> {
        await this.accountRepository.updateRaw(
            { id: account.id },
            {
                deleted: false,
                deletedAt: null,
                status: snapshot.status,
                accessToken: snapshot.accessToken,
                refreshToken: snapshot.refreshToken ?? null,
                tokenExpiresAt: snapshot.tokenExpiresAt
                    ? new Date(snapshot.tokenExpiresAt)
                    : null,
                config: snapshot.config ?? null,
            }
        );
        await this.values.delete(this.key(account.id));
        await this.relink(account, snapshot.accessToken);
    }

    /** Undoes the platform cleanup the delete ran (e.g. Telegram webhook). */
    private async relink(
        account: AccountEntity,
        accessToken: string
    ): Promise<void> {
        let platform: IOAuthPlatformService;
        try {
            platform = this.oauthPlatformFactory.getService(account.type);
        } catch {
            // No OAuth service (API channel, widget): nothing
            // was undone on delete, so there is nothing to redo.
            return;
        }
        if (!platform.onRestore) return;

        try {
            await platform.onRestore(
                this.helperEncryption.envelopeDecrypt(accessToken),
                account.externalId
            );
        } catch (error: unknown) {
            this.logger.warn(
                `relink after restore failed for ${account.type} ${account.id}: ${
                    error instanceof Error ? error.message : String(error)
                }`
            );
        }
    }

    private async save(account: AccountEntity): Promise<void> {
        const snapshot: IAccountRestoreSnapshot = {
            externalId: account.externalId,
            status: account.status,
            accessToken: account.accessToken,
            refreshToken: account.refreshToken ?? null,
            tokenExpiresAt: account.tokenExpiresAt
                ? new Date(account.tokenExpiresAt).toISOString()
                : null,
            config: account.config ?? null,
        };

        await this.values.set(
            this.key(account.id),
            JSON.stringify(snapshot),
            ACCOUNT_RESTORE_TTL_SECONDS * 1000
        );
    }

    private async read(
        accountId: string
    ): Promise<IAccountRestoreSnapshot | null> {
        const raw = await this.values.get(this.key(accountId));
        if (!raw) return null;

        try {
            // SAFETY: only `save` writes this key, with this shape.
            return JSON.parse(raw) as IAccountRestoreSnapshot;
        } catch {
            // A corrupt copy reads as expired, not as a 500.
            return null;
        }
    }

    private key(accountId: string): string {
        return `${KEY_PREFIX}:${accountId}`;
    }
}
