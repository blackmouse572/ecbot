import { ENUM_APP_STATUS_CODE_ERROR } from '@app/app/enums/app.status-code.enum';
import {
    IDatabaseCreateOptions,
    IDatabaseDeleteManyOptions,
    IDatabaseFindAllOptions,
    IDatabaseGetTotalOptions,
    IDatabaseOptions,
    IDatabaseSaveOptions,
} from '@app/common/database/interfaces/database.interface';
import {
    ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE,
    FACEBOOK_SUBSCRIPTION_FIELD,
} from '@app/common/enums/facebook.enum';
import { FacebookPageResponseDto } from '@app/common/facebook/dtos/facebook-page.response.dto';
import { FacebookPageService } from '@app/common/facebook/services/facebook-page.service';
import { FacebookWebhookService } from '@app/common/facebook/services/facebook-webhook.service';
import {
    ENVELOPE_TOKEN_PREFIX,
    HelperEncryptionService,
} from '@app/common/helper/services/helper.encryption.service';
import { IOAuthTokenResult } from '@app/common/oauth/interfaces/oauth-platform.interface';
import { OAuthPlatformFactory } from '@app/common/oauth/oauth-platform.factory';
import { BatchResultResponseDto } from '@app/common/batch/dtos/batch.response.dto';
import { runBatch } from '@app/common/batch/utils/run-batch.util';
import { hasToObject } from '@app/common/utils/common';
import { IAccountService } from '@app/modules/account/interfaces/account.service.interface';
import { ChatbotService } from '@app/modules/chatbot/services/chatbot.service';
import { UserEntity } from '@app/modules/user/repository/entities/user.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { EntityManager } from '@mikro-orm/postgresql';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { UserMetaResponseDto } from 'src/modules/user/dtos/response/user.meta.response.dto';
import { isUUID } from 'class-validator';
import slugify from 'slugify';
import {
    ACCOUNT_MEDIA_DELETE_CONCURRENCY,
    ACCOUNT_PERSONAL_TYPES,
} from '../constants/account.constant';
import { AccountCreateRequestDto } from '../dtos/request/account.create.request.dto';
import { AccountHistoryImportResponseDto } from '../dtos/response/account.history-import.response.dto';
import { AccountHistoryImportEntity } from '../repository/entities/account-history-import.entity';
import { AccountHistoryImportRepository } from '../repository/repositories/account-history-import.repository';
import { AccountUpdateStatusRequestDto } from '../dtos/request/account.update-status.request.dto';
import { AccountUpdateRequestDto } from '../dtos/request/account.update.request.dto';
import { AccountGetDetailResponseDto } from '../dtos/response/account.detail.response.dto';
import { AccountListResponseDto } from '../dtos/response/account.list.response.dto';
import { ENUM_ACCOUNT_STATUS, ENUM_ACCOUNT_TYPE } from '../enums/account.enum';
import { ENUM_ACCOUNT_STATUS_CODE_ERROR } from '../enums/account.status-code.enum';
import {
    IAccountEntityWithPages,
    IAccountSkippedPage,
} from '../interfaces/account.interface';
import { ENUM_AWS_S3_ACCESSIBILITY } from '@app/modules/aws/enums/aws.enum';
import { AwsS3Service } from '@app/modules/aws/services/aws.s3.service';
import { MESSAGE_MEDIA_KEY_PREFIX } from '@app/modules/conversation/constants/message-media.constant';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { AccountEntity } from '../repository/entities/account.entity';
import { AccountRepository } from '../repository/repositories/account.repository';
import { AccountChannelSlots } from '../utils/account-channel-slots.util';
import { AccountChannelQuotaService } from './account-channel-quota.service';

// Every account read carries enough of its workspace to label the row.
const WORKSPACE_JOIN = { path: 'workspace', select: 'name slug avatar' };

// An Instagram login or a Zalo OA login is itself the messaging channel (no
// Page in between), stored under the type its platform adapter is registered
// for, so sends can find the adapter.
const LINKED_CHANNEL_TYPE: Partial<
    Record<ENUM_ACCOUNT_TYPE, ENUM_ACCOUNT_TYPE>
> = {
    [ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT]: ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE,
    [ENUM_ACCOUNT_TYPE.ZALO_ACCOUNT]: ENUM_ACCOUNT_TYPE.ZALO_PAGE,
};

const PAGE_SUBSCRIPTION_FIELDS =
    FACEBOOK_SUBSCRIPTION_FIELD[ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE.PAGE];

@Injectable()
export class AccountService implements IAccountService {
    private readonly logger = new Logger(AccountService.name);

    constructor(
        private readonly em: EntityManager,
        private readonly accountRepository: AccountRepository,
        private readonly facebookPageService: FacebookPageService,
        private readonly facebookWebhookService: FacebookWebhookService,
        private readonly chatbotService: ChatbotService,
        private readonly oauthPlatformFactory: OAuthPlatformFactory,
        private readonly helperEncryption: HelperEncryptionService,
        private readonly historyImportRepository: AccountHistoryImportRepository,
        private readonly s3: AwsS3Service,
        private readonly conversationRepository: ConversationRepository,
        private readonly channelQuota: AccountChannelQuotaService
    ) {}

    async hasChannelInUserWorkspaces(userId: string): Promise<boolean> {
        return (await this.accountRepository.countByWorkspaceUser(userId)) > 0;
    }

    private encryptToken(token: string): string {
        if (!token) return token;
        return this.helperEncryption.envelopeEncrypt(token);
    }

    /**
     * Every write path must land an enveloped value. A value that already
     * carries the envelope prefix is a re-save of an encrypted row —
     * re-encrypting would double-wrap it and the next decrypt would return
     * ciphertext instead of the token.
     */
    private encryptIfPlain(token: string): string {
        if (!token || token.startsWith(ENVELOPE_TOKEN_PREFIX)) return token;
        return this.encryptToken(token);
    }

    decryptToken(encryptedToken: string): string {
        if (!encryptedToken) return encryptedToken;
        return this.helperEncryption.envelopeDecrypt(encryptedToken);
    }

    /** Adds {@link WORKSPACE_JOIN} to `options` unless the caller asked for it. */
    private withWorkspaceJoin(options?: Record<string, any>): any {
        const query: Record<string, any> = options ?? {};
        const joins: any[] = Array.isArray(query.join)
            ? query.join
            : query.join
              ? [query.join]
              : [];

        query.join = joins.some(join => join.path === WORKSPACE_JOIN.path)
            ? joins
            : [...joins, WORKSPACE_JOIN];

        return query;
    }

    private workspaceRef(workspaceId: string): WorkspaceEntity {
        return this.em.getReference(WorkspaceEntity, workspaceId);
    }

    /** A UUID can be either the primary key or a slug that looks like one. */
    private matchIdOrSlug(idOrSlug: string): Record<string, any> {
        return isUUID(idOrSlug)
            ? { $or: [{ id: idOrSlug }, { slug: idOrSlug }] }
            : { slug: idOrSlug };
    }

    findAll(
        find?: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<AccountEntity[]> {
        return this.accountRepository.find(
            find,
            this.withWorkspaceJoin(options)
        );
    }
    getTotal(
        find?: Record<string, any>,
        options?: IDatabaseGetTotalOptions
    ): Promise<number> {
        return this.accountRepository.getTotal(find, options);
    }
    findOneByIdOrSlug(
        id: string,
        options?: IDatabaseOptions,
        workspaceId?: string
    ): Promise<AccountEntity> {
        if (!id) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }

        // `workspaceId` is what keeps a tenant off another tenant's rows;
        // admin reads pass none and stay cross-tenant on purpose.
        return this.accountRepository.findOne(
            {
                ...this.matchIdOrSlug(id),
                ...(workspaceId && { workspace: workspaceId }),
                deletedAt: null,
            },
            {
                ...options,
                populate: [
                    'workspace',
                    'createdBy',
                    ...(options?.populate || []),
                ],
            }
        );
    }
    findOne(
        find: Record<string, any>,
        options?: IDatabaseOptions
    ): Promise<AccountEntity> {
        return this.accountRepository.findOne(
            find,
            this.withWorkspaceJoin(options)
        );
    }
    create(
        createDto: AccountCreateRequestDto,
        options?: IDatabaseCreateOptions
    ): Promise<AccountEntity> {
        const entity = new AccountEntity();
        entity.workspace = this.workspaceRef(createDto.workspace);
        entity.name = createDto.name;
        entity.slug = createDto.slug;
        entity.type = createDto.type;
        entity.status = createDto.status || ENUM_ACCOUNT_STATUS.ACTIVE;
        entity.createdBy = createDto.addedBy
            ? this.em.getReference(UserEntity, createDto.addedBy)
            : undefined;
        entity.avatar = createDto.avatar;
        entity.link = createDto.link;
        entity.accessToken = this.encryptIfPlain(createDto.accessToken);
        return this.accountRepository.create<AccountEntity>(entity, options);
    }
    updateStatus(
        repository: AccountEntity,
        { status }: AccountUpdateStatusRequestDto,
        options?: IDatabaseSaveOptions
    ): Promise<AccountEntity> {
        if (!repository) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.get.notFound',
            });
        }
        if (repository.status === status) {
            throw new ConflictException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.UNKNOWN,
                message: 'account.error.statusAlreadySet',
            });
        }
        repository.status = status;
        return this.accountRepository.save(repository, options);
    }
    /**
     * Copies the declared update fields onto the row. Fields the DTO leaves
     * out keep their current value, and keys outside the DTO are ignored — a
     * caller cannot reach `id`, `deletedAt` or the audit columns through here.
     */
    update(
        repository: AccountEntity,
        updateDto: AccountUpdateRequestDto,
        options?: IDatabaseSaveOptions
    ): Promise<AccountEntity> {
        if (!repository) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.get.notFound',
            });
        }

        const {
            name,
            link,
            type,
            avatar,
            slug,
            status,
            workspace,
            accessToken,
        } = updateDto;

        if (name !== undefined) repository.name = name;
        if (link !== undefined) repository.link = link;
        if (type !== undefined) repository.type = type;
        if (avatar !== undefined) repository.avatar = avatar;
        if (slug !== undefined) repository.slug = slug;
        if (status !== undefined) repository.status = status;
        if (workspace !== undefined) {
            repository.workspace = this.workspaceRef(workspace);
        }
        if (accessToken !== undefined) {
            repository.accessToken = this.encryptIfPlain(accessToken);
        }

        return this.accountRepository.save(repository, options);
    }

    /** Switch the bot off (or back on) for one channel. */
    setRepliesPaused(
        account: AccountEntity,
        repliesPaused: boolean,
        actionBy: string
    ): Promise<AccountEntity> {
        account.repliesPaused = repliesPaused;
        return this.accountRepository.save(account, { actionBy });
    }

    softDelete(
        repository: AccountEntity,
        options?: IDatabaseSaveOptions
    ): Promise<AccountEntity> {
        if (!repository) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.notFound',
            });
        }
        repository.deletedAt = new Date();
        return this.accountRepository.save(repository, options);
    }

    async findAccountsNotBelongingToAnyChatbot(
        workspaceId?: string,
        options?: IDatabaseFindAllOptions
    ): Promise<AccountEntity[]> {
        // A soft-deleted chatbot's accounts count as unlinked too.
        const find: Record<string, any> = {
            deletedAt: null,
            $or: [{ chatbot: null }, { chatbot: { deletedAt: { $ne: null } } }],
            ...(workspaceId && { workspace: workspaceId }),
        };

        return this.accountRepository.find(
            find,
            this.withWorkspaceJoin(options)
        );
    }

    deleteMany(
        find?: Record<string, any>,
        options?: IDatabaseDeleteManyOptions
    ): Promise<boolean> {
        return this.accountRepository.deleteMany(find, options).then(result => {
            return !!(result && (result as any).deletedCount > 0);
        });
    }

    /** Each listed channel's import of old messages, keyed by account id. */
    async findHistoryImports(
        accountIds: string[]
    ): Promise<Map<string, AccountHistoryImportEntity>> {
        const imports =
            await this.historyImportRepository.findByAccounts(accountIds);
        return new Map(
            imports.map(i => [
                typeof i.account === 'object' ? i.account.id : i.account,
                i,
            ])
        );
    }

    findHistoryImport(
        accountId: string
    ): Promise<AccountHistoryImportEntity | null> {
        return this.historyImportRepository.findByAccount(accountId);
    }

    mapHistoryImport(
        historyImport: AccountHistoryImportEntity | null | undefined
    ): AccountHistoryImportResponseDto | null {
        if (!historyImport) return null;
        return plainToInstance(
            AccountHistoryImportResponseDto,
            {
                status: historyImport.status,
                days: historyImport.days,
                since: historyImport.since,
                total: historyImport.total ?? null,
                done: historyImport.done,
                messages: historyImport.messages,
                newCustomers: historyImport.newCustomers,
                startedAt: historyImport.startedAt ?? null,
                finishedAt: historyImport.finishedAt ?? null,
            },
            { excludeExtraneousValues: true }
        );
    }

    mapList(
        accounts: AccountEntity[],
        historyImports: Map<string, AccountHistoryImportEntity> = new Map()
    ): AccountListResponseDto[] {
        // A populated user carries every column (password hash, salt, MFA
        // secret); only the fields UserMetaResponseDto exposes travel.
        const auditUser = (user: unknown) =>
            user && typeof user === 'object'
                ? plainToInstance(UserMetaResponseDto, user, {
                      excludeExtraneousValues: true,
                  })
                : user;

        return accounts.map((a: AccountEntity) => {
            const obj = hasToObject(a) ? a.toObject() : a;
            // A populated chatbot carries every column; only the summary
            // travels. A soft-deleted one counts as no agent, same rule as
            // findAccountsNotBelongingToAnyChatbot. Unpopulated callers get
            // the reference id, which is not a summary either.
            const chatbot = (obj as any).chatbot as
                | {
                      id: string;
                      name: string;
                      type: string;
                      deletedAt?: Date | null;
                  }
                | string
                | null
                | undefined;

            return {
                ...obj,
                cookies: undefined,
                proxies: undefined,
                accessToken: undefined,
                // `config` carries the API channel's envelope-encrypted signing
                // secret (and the widget's settings). MikroORM's `hidden` only
                // applies when the entity is serialized through `wrap()`; here
                // the spread copies the instance's own fields, so a list read
                // used to hand out every channel's secret. The detail DTO
                // exposes `callbackUrl` instead.
                config: undefined,
                refreshToken: undefined,
                createdBy: auditUser((obj as any).createdBy),
                updatedBy: auditUser((obj as any).updatedBy),
                chatbot:
                    chatbot && typeof chatbot === 'object' && !chatbot.deletedAt
                        ? {
                              id: chatbot.id,
                              name: chatbot.name,
                              type: chatbot.type,
                          }
                        : null,
                historyImport: this.mapHistoryImport(historyImports.get(a.id)),
            } as unknown as AccountListResponseDto;
        });
    }

    mapDetail(
        account: AccountEntity,
        historyImport?: AccountHistoryImportEntity | null
    ): AccountGetDetailResponseDto {
        const dto = plainToInstance(AccountGetDetailResponseDto, account, {
            excludeExtraneousValues: true,
        });
        dto.historyImport = historyImport
            ? this.mapHistoryImport(historyImport)
            : null;
        return dto;
    }

    /**
     * Exchanges an OAuth code for a channel and stores it. Facebook also
     * brings in every Page the user manages, as child accounts.
     */
    async syncAccount(
        code: string,
        platform: ENUM_ACCOUNT_TYPE,
        workspaceId: string,
        userId: string,
        actionBy?: string
    ): Promise<IAccountEntityWithPages> {
        const profile = await this.exchangeCode(code, platform);
        const pages =
            platform === ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT
                ? await this.listFacebookPages(profile)
                : [];
        return this.linkExchanged(
            profile,
            platform,
            pages,
            workspaceId,
            actionBy || userId
        );
    }

    /** The OAuth profile (tokens included) behind a sign-in code. */
    async exchangeCode(
        code: string,
        platform: ENUM_ACCOUNT_TYPE
    ): Promise<IOAuthTokenResult> {
        const platformService = this.oauthPlatformFactory.getService(platform);
        const profile = await platformService.getTokenAndProfile(code);

        if (!profile?.accessToken) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'account.error.accessTokenNotFound',
            });
        }
        return profile;
    }

    /** The Pages a Facebook login manages, with their Page tokens. */
    listFacebookPages(
        profile: IOAuthTokenResult
    ): Promise<FacebookPageResponseDto[]> {
        return this.facebookPageService.getPages({
            userId: profile.externalId,
            accessToken: profile.accessToken,
        });
    }

    /**
     * Stores an exchanged profile's channels in the workspace: for Facebook
     * only `pages` connect (and get the webhook), for other platforms the
     * login and its `additionalAccounts`.
     */
    async linkExchanged(
        profile: IOAuthTokenResult,
        platform: ENUM_ACCOUNT_TYPE,
        pages: FacebookPageResponseDto[],
        workspaceId: string,
        actor: string
    ): Promise<IAccountEntityWithPages> {
        // Subscribing before the write keeps a half-linked account out of the
        // database when Facebook rejects the webhook.
        if (platform === ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT) {
            await this.subscribeFacebookPages(pages);
        }

        // The Meta calls above stay outside: the lock covers only the count
        // and the writes, so two connects of one workspace cannot both take
        // the plan's last channel.
        return this.channelQuota.withSlots(workspaceId, slots =>
            this.linkProfile(
                profile,
                platform,
                pages,
                workspaceId,
                actor,
                slots
            )
        );
    }

    /** Stores a profile's channels in the workspace, within its plan. */
    private async linkProfile(
        profile: IOAuthTokenResult,
        platform: ENUM_ACCOUNT_TYPE,
        pages: FacebookPageResponseDto[],
        workspaceId: string,
        actor: string,
        slots: AccountChannelSlots
    ): Promise<IAccountEntityWithPages> {
        const channelType = LINKED_CHANNEL_TYPE[platform] ?? platform;
        // A Facebook login owned by another workspace cannot be written here:
        // its unique externalId is taken. Report it instead of failing the
        // whole link, and keep going so the Pages that are still free connect.
        // Other platforms have no Pages to salvage, so their conflict stays a
        // 409.
        const loginElsewhere =
            platform === ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT
                ? await this.findLinkedElsewhere(
                      profile.externalId,
                      workspaceId
                  )
                : null;
        // A login that is itself the channel needs a free one on the plan; a
        // personal Facebook login only parents Pages and needs none.
        if (!loginElsewhere && !ACCOUNT_PERSONAL_TYPES.includes(channelType)) {
            await slots.take(profile.externalId);
        }
        const linked = loginElsewhere
            ? null
            : await this.upsertLinkedAccount(
                  profile,
                  channelType,
                  workspaceId,
                  actor
              );

        // A Page already linked in another workspace stays there; the rest
        // still connect, and the skipped ones are reported back with the
        // workspace that owns them.
        const skippedPages: IAccountSkippedPage[] = [];
        if (loginElsewhere) {
            skippedPages.push({
                externalId: profile.externalId,
                name: profile.name,
                avatar: profile.avatar,
                type: channelType,
                workspace: await this.skippedWorkspace(
                    loginElsewhere.workspace,
                    actor
                ),
            });
        }
        const freePages: FacebookPageResponseDto[] = [];
        for (const page of pages) {
            const pageElsewhere = await this.findLinkedElsewhere(
                page.id,
                workspaceId
            );
            if (pageElsewhere) {
                skippedPages.push({
                    externalId: page.id,
                    name: page.name,
                    avatar: page.picture?.data?.url,
                    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    workspace: await this.skippedWorkspace(
                        pageElsewhere.workspace,
                        actor
                    ),
                });
            } else if (
                await slots.takeOrSkip({
                    externalId: page.id,
                    name: page.name,
                    avatar: page.picture?.data?.url,
                    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                })
            ) {
                freePages.push(page);
            }
        }
        const linkedPages = await Promise.all(
            freePages.map(page =>
                this.upsertLinkedPage(
                    page,
                    linked ?? undefined,
                    workspaceId,
                    actor
                )
            )
        );
        const linkedSiblings = await this.upsertSiblingAccounts(
            profile.additionalAccounts ?? [],
            channelType,
            workspaceId,
            actor,
            slots
        );

        const result = linked
            ? this.joinAccountsWithPages(linked, [
                  ...linkedPages,
                  ...linkedSiblings,
              ])
            : this.unlinkedLoginResult(
                  profile,
                  channelType,
                  workspaceId,
                  linkedPages,
                  linkedSiblings
              );

        return {
            ...result,
            skippedPages: [...skippedPages, ...slots.skipped],
        };
    }

    /** Keyed on `externalId`, so re-linking refreshes the existing row. */
    private async upsertLinkedAccount(
        profile: IOAuthTokenResult,
        channelType: ENUM_ACCOUNT_TYPE,
        workspaceId: string,
        actor: string
    ): Promise<AccountEntity> {
        await this.releaseDeletedElsewhere(profile.externalId, workspaceId);
        return this.accountRepository.upsert(
            {
                workspace: this.workspaceRef(workspaceId),
                externalId: profile.externalId,
                accessToken: this.encryptToken(profile.accessToken),
                refreshToken: profile.refreshToken
                    ? this.encryptToken(profile.refreshToken)
                    : undefined,
                tokenExpiresAt: profile.tokenExpiresAt,
                name: profile.name,
                slug: slugify(profile.name + profile.externalId),
                avatar: profile.avatar,
                link: profile.link,
                type: channelType,
                status: ENUM_ACCOUNT_STATUS.ACTIVE,
            },
            actor
        );
    }

    /**
     * Siblings from the same login (e.g. every number of a WhatsApp Business
     * account), shown alongside pages in the link response. One already linked
     * in another workspace is left there: the user did not pick it, and the
     * externalId-keyed upsert would otherwise move it here.
     */
    private async upsertSiblingAccounts(
        siblings: IOAuthTokenResult[],
        channelType: ENUM_ACCOUNT_TYPE,
        workspaceId: string,
        actor: string,
        slots: AccountChannelSlots
    ): Promise<AccountEntity[]> {
        const linked: AccountEntity[] = [];
        for (const sibling of siblings) {
            if (await this.isLinkedElsewhere(sibling.externalId, workspaceId)) {
                continue;
            }
            const free = await slots.takeOrSkip({
                externalId: sibling.externalId,
                name: sibling.name,
                avatar: sibling.avatar,
                type: channelType,
            });
            if (!free) continue;
            linked.push(
                await this.upsertLinkedAccount(
                    sibling,
                    channelType,
                    workspaceId,
                    actor
                )
            );
        }
        return linked;
    }

    private async isLinkedElsewhere(
        externalId: string,
        workspaceId: string
    ): Promise<boolean> {
        return !!(await this.findLinkedElsewhere(externalId, workspaceId));
    }

    /**
     * The live row for `externalId` when another workspace owns it. Populates
     * the workspace so a skipped entry can name it in the connect dialog.
     */
    private async findLinkedElsewhere(
        externalId: string,
        workspaceId: string
    ): Promise<AccountEntity | null> {
        const existing = await this.accountRepository.findOne(
            { externalId, deletedAt: null },
            { populate: ['workspace'] }
        );
        return existing && existing.workspace?.id !== workspaceId
            ? existing
            : null;
    }

    /**
     * The owning workspace's name, only for someone who belongs to it: a
     * Page admin who is not a member there must not learn its name.
     */
    private async skippedWorkspace(
        workspace: WorkspaceEntity | undefined,
        userId: string
    ): Promise<IAccountSkippedPage['workspace']> {
        if (!workspace) return undefined;
        return (await this.accountRepository.isWorkspaceUser(workspace, userId))
            ? { name: workspace.name }
            : undefined;
    }

    /**
     * The unique `externalId` cannot be held by two rows. A soft-deleted
     * leftover of another workspace is cleared before the link: one from a
     * deleted workspace is purged with its history, one from a workspace that
     * is still live is kept with the externalId released so this workspace
     * can link the channel. A leftover of this same workspace is left alone: the upsert
     * revives it.
     */
    private async releaseDeletedElsewhere(
        externalId: string,
        workspaceId: string
    ): Promise<void> {
        const stale = await this.accountRepository.findOne({
            externalId,
            deletedAt: { $ne: null },
            workspace: { id: { $ne: workspaceId } },
        });
        if (!stale) return;

        if (stale.workspace?.deletedAt) {
            await this.purgeAccount(stale.id);
            return;
        }

        // The row stays as history; only its unique key is freed.
        await this.accountRepository.updateRaw(
            { id: stale.id },
            { externalId: `deleted-${stale.id}` }
        );
    }

    /** A page carries its own token and hangs off the account that owns it. */
    private async upsertLinkedPage(
        page: FacebookPageResponseDto,
        parent: AccountEntity | undefined,
        workspaceId: string,
        actor: string
    ): Promise<AccountEntity> {
        await this.releaseDeletedElsewhere(page.id, workspaceId);
        return this.accountRepository.upsert(
            {
                workspace: this.workspaceRef(workspaceId),
                externalId: page.id,
                accessToken: this.encryptToken(page.access_token),
                name: page.name,
                slug: slugify(page.name + page.id),
                avatar: page.picture?.data?.url,
                link: `https://www.facebook.com/${page.id}`,
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                status: ENUM_ACCOUNT_STATUS.ACTIVE,
                // Omit the key when there is no parent: upsert Object.assigns
                // onto an existing row, so `account: undefined` would clear a
                // parent the Page already has in this workspace.
                ...(parent
                    ? {
                          account: this.em.getReference(
                              AccountEntity,
                              parent.id
                          ),
                      }
                    : {}),
            },
            actor
        );
    }

    /**
     * The connect dialog still needs a result when the login belongs to
     * another workspace. Nothing of the login is written here, so this is a
     * response-only shape carrying its public profile and the Pages that did
     * link; `id` stays empty (there is no row) and the timestamps are the link
     * attempt time. The skipped list says what stayed elsewhere.
     */
    private unlinkedLoginResult(
        profile: IOAuthTokenResult,
        type: ENUM_ACCOUNT_TYPE,
        workspaceId: string,
        linkedPages: AccountEntity[],
        linkedSiblings: AccountEntity[]
    ): IAccountEntityWithPages {
        return {
            id: '',
            externalId: profile.externalId,
            name: profile.name,
            slug: slugify(profile.name + profile.externalId),
            avatar: profile.avatar,
            link: profile.link,
            type,
            status: ENUM_ACCOUNT_STATUS.ACTIVE,
            workspace: this.workspaceRef(workspaceId),
            deleted: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            pages: [...linkedPages, ...linkedSiblings].map(page => ({
                ...page,
                accessToken: undefined,
            })),
            cookies: [],
            proxies: [],
        } as unknown as IAccountEntityWithPages;
    }

    /**
     * Registers the app-level page webhook, then subscribes every page the
     * linked user manages. Returns those pages so they can be stored.
     */
    private async subscribeFacebookPages(
        pages: FacebookPageResponseDto[]
    ): Promise<void> {
        const registered = await this.facebookWebhookService.registerWebhook({
            object: ENUM_FACEBOOK_OBJECT_TO_SUBCRIBE.PAGE,
            fields: PAGE_SUBSCRIPTION_FIELDS,
        });

        if (!registered) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'facebook.error.webhookRegistrationFailed',
            });
        }

        if (pages.length) {
            const subscribed =
                await this.facebookWebhookService.subscribePageWebhook(
                    pages,
                    PAGE_SUBSCRIPTION_FIELDS
                );

            if (!subscribed) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: 'facebook.error.webhookSubscriptionFailed',
                });
            }
        }
    }

    async deleteSyncAccount(
        accountId: string,
        workspaceId: string,
        actionBy?: string
    ): Promise<boolean> {
        const removed = await this.unlinkAccount(
            accountId,
            workspaceId,
            actionBy
        );
        return removed.length > 0;
    }

    /**
     * Unlinks every account in `ids`, each in the workspace `workspaceOf`
     * returns for it, and reports per id. An account that is not there fails
     * with `account.error.notFound`. Unlinking a login's last Page removes the
     * login too, so a later id naming that login counts as done.
     * `onUnlinked` gets every id one unlink removed (the login included),
     * inside that id's batch step.
     */
    async unlinkAccounts(
        ids: string[],
        workspaceOf: (accountId: string) => Promise<string>,
        actionBy?: string,
        onUnlinked?: (removedIds: string[]) => Promise<void>
    ): Promise<BatchResultResponseDto> {
        const removed = new Set<string>();

        return runBatch(ids, async accountId => {
            if (removed.has(accountId)) return;

            const unlinked = await this.unlinkAccount(
                accountId,
                await workspaceOf(accountId),
                actionBy
            );

            if (!unlinked.length) {
                throw new NotFoundException({
                    statusCode: ENUM_ACCOUNT_STATUS_CODE_ERROR.NOT_FOUND,
                    message: 'account.error.notFound',
                });
            }

            unlinked.forEach(id => removed.add(id));
            await onUnlinked?.(unlinked);
        });
    }

    /**
     * Unlinks the account and returns every id removed: the account, plus its
     * hidden Facebook login when this was the login's last Page. Empty when
     * the workspace has no such account.
     */
    async unlinkAccount(
        accountId: string,
        workspaceId: string,
        actionBy?: string
    ): Promise<string[]> {
        const account = await this.accountRepository.findOne(
            {
                id: accountId,
                workspace: workspaceId,
                deletedAt: null,
            },
            // `account` is a lazy relation: without populate the FK is never
            // selected, so a Page's login can't be found and the last Page
            // leaves it linked forever (#753).
            { populate: ['account'] }
        );

        if (!account) return [];

        await this.runPlatformUnlinkCleanup(account);

        // Sub-accounts (pages under a parent account) are a separate entity
        // with their own lifecycle — unlinking this account must not touch
        // them or their conversations; only this account's own data.
        // One transaction: the channel is unlinked with its history or not
        // at all, never left linked with an empty inbox.
        const conversationIds = await this.em.transactional(async tem => {
            await this.softDeleteAccount(accountId, tem, actionBy);
            return this.conversationRepository.deleteByAccount(accountId, tem);
        });
        await this.deleteConversationMedia(conversationIds);

        return [
            accountId,
            ...(await this.deleteEmptyFacebookLogin(
                account,
                workspaceId,
                actionBy
            )),
        ];
    }

    /**
     * Deleting a channel deletes its conversations with their messages,
     * follow-ups and logs. Customers stay (they can write on other channels),
     * and so do orders, without their link to the deleted conversation. The
     * account row is soft-deleted and its credentials cleared; connecting the
     * same channel again revives the row through `AccountRepository.upsert`,
     * with an empty inbox.
     */
    private async softDeleteAccount(
        accountId: string,
        tem: EntityManager,
        actionBy?: string
    ): Promise<void> {
        await this.accountRepository.updateRaw(
            { id: accountId },
            {
                deleted: true,
                deletedAt: new Date(),
                status: ENUM_ACCOUNT_STATUS.INACTIVE,
                accessToken: '',
                refreshToken: null,
                tokenExpiresAt: null,
                config: null,
                ...(actionBy ? { deletedBy: actionBy } : {}),
            },
            { em: tem }
        );
    }

    /**
     * The app hides personal Facebook logins, so people only unlink Pages.
     * Once the last Page is gone the login goes too; left behind, it would
     * keep that Facebook account tied to this workspace.
     */
    private async deleteEmptyFacebookLogin(
        account: AccountEntity,
        workspaceId: string,
        actionBy?: string
    ): Promise<string[]> {
        const loginId =
            account.type === ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE
                ? account.account?.id
                : undefined;
        if (!loginId) return [];

        const pagesLeft = await this.accountRepository.getTotal({
            account: loginId,
            deletedAt: null,
        });
        return pagesLeft === 0
            ? this.unlinkAccount(loginId, workspaceId, actionBy)
            : [];
    }

    /** Hard-deletes an account with its conversations and their history. */
    private async purgeAccount(accountId: string): Promise<void> {
        const conversationIds = await this.em.transactional(async tem => {
            const ids = await this.conversationRepository.deleteByAccount(
                accountId,
                tem
            );
            await tem.nativeDelete(AccountEntity, { id: accountId });
            return ids;
        });
        await this.deleteConversationMedia(conversationIds);
    }

    /**
     * Each conversation keeps its photos and files in its own folder. Runs
     * after the rows are committed, a few folders at a time with one retry
     * each. A folder that still fails is logged and left: the delete is not
     * undone for it, the same contract as customer erasure.
     */
    private async deleteConversationMedia(
        conversationIds: string[]
    ): Promise<void> {
        const failed: string[] = [];
        for (
            let i = 0;
            i < conversationIds.length;
            i += ACCOUNT_MEDIA_DELETE_CONCURRENCY
        ) {
            const batch = conversationIds.slice(
                i,
                i + ACCOUNT_MEDIA_DELETE_CONCURRENCY
            );
            await Promise.all(
                batch.map(async id => {
                    const dir = `${MESSAGE_MEDIA_KEY_PREFIX}/${id}/`;
                    if (!(await this.deleteDirWithRetry(dir))) failed.push(dir);
                })
            );
        }
        if (failed.length) {
            this.logger.error(
                `channel delete: ${failed.length} media folders not deleted: ${failed.join(', ')}`
            );
        }
    }

    private async deleteDirWithRetry(dir: string): Promise<boolean> {
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                await this.s3.deleteDir(dir, {
                    access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE,
                });
                return true;
            } catch (err: unknown) {
                this.logger.warn(
                    `media delete failed for ${dir} (attempt ${attempt + 1}): ${(err as Error).message}`
                );
            }
        }
        return false;
    }

    /**
     * Meta data deletion request: unlinks the person's Facebook login (name,
     * avatar, user token) in every workspace. Pages linked through it belong
     * to the business and stay, but their page tokens were issued under that
     * person's grant, so those are cleared and the pages wait for a reconnect.
     * Returns the ids of the logins that were removed.
     */
    async deleteFacebookUserData(facebookUserId: string): Promise<string[]> {
        const accounts = await this.accountRepository.find({
            externalId: facebookUserId,
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            deletedAt: null,
        });

        const deleted: string[] = [];
        for (const account of accounts) {
            // Before the delete: it nulls the pages' parent reference.
            await this.accountRepository.updateManyRaw(
                { account: account.id, type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE },
                { accessToken: '', status: ENUM_ACCOUNT_STATUS.INACTIVE }
            );
            if (
                await this.deleteSyncAccount(account.id, account.workspace.id)
            ) {
                deleted.push(account.id);
            }
        }
        return deleted;
    }

    /**
     * Meta deauthorize callback: the person removed the app from Facebook,
     * which revokes the grant behind every token it issued them. Their
     * Facebook logins are marked disconnected in every workspace, and the
     * pages connected through them lose a page token that no longer works, so
     * nothing keeps reporting as connected until a send fails. Unlike data
     * deletion nothing is removed — this only unlinks. Returns the ids of the
     * logins that were marked.
     */
    async deauthorizeFacebookUserData(
        facebookUserId: string
    ): Promise<string[]> {
        const accounts = await this.accountRepository.find({
            externalId: facebookUserId,
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
            deletedAt: null,
        });
        if (accounts.length === 0) return [];

        const accountIds = accounts.map(account => account.id);
        await this.accountRepository.updateManyRaw(
            {
                account: { $in: accountIds },
                type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            },
            { accessToken: '', status: ENUM_ACCOUNT_STATUS.INACTIVE }
        );
        await this.accountRepository.updateManyRaw(
            { id: { $in: accountIds } },
            { accessToken: '', status: ENUM_ACCOUNT_STATUS.INACTIVE }
        );
        return accountIds;
    }

    /**
     * Best-effort per-platform cleanup on unlink (e.g. Telegram deregisters its
     * webhook). Resolved generically via the OAuth platform registry; platforms
     * that don't need cleanup simply don't implement `onUnlink`. Never aborts
     * the unlink — unsupported platforms or cleanup failures are swallowed.
     */
    private async runPlatformUnlinkCleanup(
        account: AccountEntity
    ): Promise<void> {
        try {
            const platformService = this.oauthPlatformFactory.getService(
                account.type
            );
            if (platformService.onUnlink && account.accessToken) {
                await platformService.onUnlink(
                    this.decryptToken(account.accessToken)
                );
            }
        } catch {
            // Platform has no OAuth service (e.g. API channel) or cleanup
            // failed — unlinking must proceed regardless.
        }
    }

    joinAccountsWithPages(
        account: AccountEntity,
        pages: AccountEntity[]
    ): IAccountEntityWithPages {
        return {
            ...account,
            accessToken: undefined,
            pages: pages.map(page => ({
                ...page,
                accessToken: undefined,
            })),
            cookies: [],
            proxies: [],
        } as IAccountEntityWithPages;
    }

    upsert(dto: AccountCreateRequestDto, options?: IDatabaseCreateOptions) {
        const entity = new AccountEntity();
        entity.workspace = this.workspaceRef(dto.workspace);
        entity.name = dto.name;
        entity.slug = slugify(dto.name);
        entity.type = dto.type;
        entity.status = dto.status || ENUM_ACCOUNT_STATUS.ACTIVE;
        entity.createdBy = dto.addedBy
            ? this.em.getReference(UserEntity, dto.addedBy)
            : undefined;
        entity.avatar = dto.avatar;
        entity.link = dto.link;
        entity.accessToken = this.encryptIfPlain(dto.accessToken);
        return this.accountRepository.upsert(
            entity,
            dto.addedBy || '',
            options
        );
    }
}
