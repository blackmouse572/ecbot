import { randomUUID } from 'crypto';
import { FacebookPageResponseDto } from '@app/common/facebook/dtos/facebook-page.response.dto';
import { HelperEncryptionService } from '@app/common/helper/services/helper.encryption.service';
import { IOAuthTokenResult } from '@app/common/oauth/interfaces/oauth-platform.interface';
import { RedisFailoverValueStore } from '@app/common/redis/redis-failover-value.store';
import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { ACCOUNT_LINK_PICK_TTL_SECONDS } from '../constants/account.constant';
import {
    ENUM_ACCOUNT_LINK_CANDIDATE_STATE,
    ENUM_ACCOUNT_TYPE,
} from '../enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import { IAccountEntityWithPages } from '../interfaces/account.interface';
import {
    IAccountLinkCandidate,
    IAccountLinkOption,
    IAccountLinkPickSession,
    IAccountLinkPreview,
} from '../interfaces/account-link-pick.interface';
import { AccountRepository } from '../repository/repositories/account.repository';
import { AccountChannelQuotaService } from './account-channel-quota.service';
import { AccountService } from './account.service';

/**
 * Connect in two steps for logins that bring several channels: `preview`
 * reads what the login offers and keeps it (encrypted, 15 minutes) without
 * connecting anything, `confirm` connects only the picked channels.
 */
@Injectable()
export class AccountLinkPickService {
    constructor(
        private readonly accountService: AccountService,
        private readonly accountRepository: AccountRepository,
        private readonly channelQuota: AccountChannelQuotaService,
        private readonly helperEncryption: HelperEncryptionService,
        private readonly values: RedisFailoverValueStore
    ) {}

    async preview(
        code: string,
        platform: ENUM_ACCOUNT_TYPE,
        workspaceId: string,
        userId: string
    ): Promise<IAccountLinkPreview> {
        const profile = await this.accountService.exchangeCode(code, platform);
        const pages =
            platform === ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT
                ? await this.accountService.listFacebookPages(profile)
                : [];
        const session: IAccountLinkPickSession = {
            workspaceId,
            userId,
            platform,
            profile,
            pages,
        };

        const candidates = await this.candidatesOf(
            this.optionsOf(session),
            workspaceId,
            userId
        );

        const selectionId = randomUUID();
        await this.values.set(
            this.key(selectionId),
            this.helperEncryption.envelopeEncrypt(JSON.stringify(session)),
            ACCOUNT_LINK_PICK_TTL_SECONDS * 1000
        );

        const { used, limit } = await this.channelQuota.getQuota(workspaceId);
        return {
            selectionId,
            candidates,
            slotsLeft: limit === null ? null : Math.max(0, limit - used),
        };
    }

    /**
     * Connects the picked channels, plus the ones already in this workspace
     * so their tokens refresh. A pick another workspace has is dropped. The
     * plan limit is checked again under the workspace lock.
     */
    async confirm(
        selectionId: string,
        externalIds: string[],
        workspaceId: string,
        userId: string
    ): Promise<IAccountEntityWithPages> {
        const session = await this.read(selectionId, workspaceId, userId);
        // States are read again: another connect may have taken a channel
        // since the preview.
        const candidates = await this.candidatesOf(
            this.optionsOf(session),
            workspaceId,
            userId
        );
        const picked = new Set(
            candidates.flatMap(({ state, externalId }) =>
                state === ENUM_ACCOUNT_LINK_CANDIDATE_STATE.LINKED_HERE ||
                (state === ENUM_ACCOUNT_LINK_CANDIDATE_STATE.AVAILABLE &&
                    externalIds.includes(externalId))
                    ? [externalId]
                    : []
            )
        );

        const result = await this.linkPicked(session, picked, workspaceId);
        await this.values.delete(this.key(selectionId));
        return result;
    }

    private linkPicked(
        session: IAccountLinkPickSession,
        picked: Set<string>,
        workspaceId: string
    ): Promise<IAccountEntityWithPages> {
        const { platform, profile, userId } = session;
        if (platform === ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT) {
            const pages = session.pages.filter(page => picked.has(page.id));
            if (!pages.length) throw this.nothingPicked();
            return this.accountService.linkExchanged(
                profile,
                platform,
                pages,
                workspaceId,
                userId
            );
        }

        // The first picked number stands in for the login, the rest ride
        // along as its siblings.
        const [first, ...rest] = this.numbersOf(profile).filter(number =>
            picked.has(number.externalId)
        );
        if (!first) throw this.nothingPicked();
        return this.accountService.linkExchanged(
            { ...first, additionalAccounts: rest },
            platform,
            [],
            workspaceId,
            userId
        );
    }

    private optionsOf(session: IAccountLinkPickSession): IAccountLinkOption[] {
        if (session.platform === ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT) {
            return session.pages.map((page: FacebookPageResponseDto) => ({
                externalId: page.id,
                name: page.name,
                avatar: page.picture?.data?.url,
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            }));
        }
        return this.numbersOf(session.profile).map(number => ({
            externalId: number.externalId,
            name: number.name,
            avatar: number.avatar,
            type: session.platform,
        }));
    }

    private numbersOf(profile: IOAuthTokenResult): IOAuthTokenResult[] {
        const { additionalAccounts, ...login } = profile;
        return [login, ...(additionalAccounts ?? [])];
    }

    /** Each option's state, in two queries whatever the number of options. */
    private async candidatesOf(
        options: IAccountLinkOption[],
        workspaceId: string,
        userId: string
    ): Promise<IAccountLinkCandidate[]> {
        if (!options.length) return [];
        const accounts = await this.accountRepository.findLiveByExternalIds(
            options.map(option => option.externalId)
        );
        const byExternalId = new Map(
            accounts.map(account => [account.externalId, account])
        );
        const elsewhere = accounts.flatMap(({ workspace }) =>
            workspace && workspace.id !== workspaceId ? [workspace] : []
        );
        // A Page admin who is not a member there must not learn its name.
        const memberOf = elsewhere.length
            ? await this.accountRepository.workspaceIdsOfUser(elsewhere, userId)
            : new Set<string>();

        return options.map(option => {
            const account = byExternalId.get(option.externalId);
            if (!account) {
                return {
                    ...option,
                    state: ENUM_ACCOUNT_LINK_CANDIDATE_STATE.AVAILABLE,
                };
            }
            if (account.workspace?.id === workspaceId) {
                return {
                    ...option,
                    state: ENUM_ACCOUNT_LINK_CANDIDATE_STATE.LINKED_HERE,
                };
            }
            const workspace = account.workspace;
            return {
                ...option,
                state: ENUM_ACCOUNT_LINK_CANDIDATE_STATE.LINKED_ELSEWHERE,
                workspace:
                    workspace && memberOf.has(workspace.id)
                        ? { name: workspace.name }
                        : undefined,
            };
        });
    }

    /** The session, only for the workspace and user that started it. */
    private async read(
        selectionId: string,
        workspaceId: string,
        userId: string
    ): Promise<IAccountLinkPickSession> {
        const raw = await this.values.get(this.key(selectionId));
        // SAFETY: only `preview` writes this key, with this shape.
        const session = raw
            ? (JSON.parse(
                  this.helperEncryption.envelopeDecrypt(raw)
              ) as IAccountLinkPickSession)
            : null;
        if (
            !session ||
            session.workspaceId !== workspaceId ||
            session.userId !== userId
        ) {
            throw new NotFoundException({
                statusCode:
                    ENUM_ACCOUNT_STATUS_CODE_ERROR.LINK_SELECTION_EXPIRED,
                message: 'account.error.linkSelectionExpired',
            });
        }
        return session;
    }

    private nothingPicked(): BadRequestException {
        return new BadRequestException({
            statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.LINK_NOTHING_PICKED,
            message: 'account.error.linkNothingPicked',
        });
    }

    private key(selectionId: string): string {
        return `account:link-pick:${selectionId}`;
    }
}
