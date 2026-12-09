import { ENUM_APP_STATUS_CODE_ERROR } from '@app/app/enums/app.status-code.enum';
import { ENUM_REQUEST_STATUS_CODE_ERROR } from '@app/common/request/enums/request.status-code.enum';
import {
    IDatabaseCreateOptions,
    IDatabaseDeleteManyOptions,
    IDatabaseFindAllOptions,
    IDatabaseGetTotalOptions,
    IDatabaseOptions,
    IDatabaseSaveOptions,
} from '@app/common/database/interfaces/database.interface';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { CloneChatbotRequestDto } from '../dtos/request/chatbot.clone.request.dto';
import { IChatbotService } from '@app/modules/chatbot/interfaces/chatbot.service.interface';
import { IChatbotLinkAccountsResult } from '@app/modules/chatbot/interfaces/chatbot.interface';
import {
    agentProfileSchema,
    compilePrompt,
    type AgentProfile,
} from '@repo/agent-blueprint';
import { Collection, EntityManager, FilterQuery, wrap } from '@mikro-orm/core';
import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { ChatbotCreateRequestDto } from '../dtos/request/chatbot.create.request.dto';
import { ChatbotUpdateRequestDto } from '../dtos/request/chatbot.update.request.dto';
import { ChatbotGetDetailResponseDto } from '../dtos/response/chatbot.detail.response.dto';
import { ChatbotListResponseDto } from '../dtos/response/chatbot.list.response.dto';
import {
    ENUM_CHATBOT_MODEL_PROVIDER,
    ENUM_CHATBOT_STATUS,
} from '../enums/chatbot.enum';
import { ENUM_CHATBOT_STATUS_CODE_ERROR } from '../enums/chatbot.status-code.enum';
import { ChatbotEntity } from '../repository/entities/chatbot.entity';
import { ChatbotRepository } from '../repository/repositories/chatbot.repository';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import { ChatbotToolEntity } from 'src/modules/tool/repository/entities/chatbot-tool.entity';
import { ChatbotKnowledgeItemEntity } from 'src/modules/knowledge-base/repository/entities/chatbot-knowledge-item.entity';
import { ChatbotSkillEntity } from 'src/modules/skill/repository/entities/chatbot-skill.entity';
import { ChatbotCacheService } from 'src/modules/ai-cache/services/chatbot-cache.service';
import { RAGEntity } from 'src/modules/rag/repository/entities/rag.entity';
import { ENUM_RAG_STATUS } from 'src/modules/rag/enums/rag.status.enum';

type ChatbotCreateEntityFields = Omit<
    ChatbotCreateRequestDto,
    'accounts' | 'agentProfile'
> & {
    modelProvider: ENUM_CHATBOT_MODEL_PROVIDER;
    agentProfile?: AgentProfile;
};

@Injectable()
export class ChatbotService implements IChatbotService {
    private readonly logger = new Logger(ChatbotService.name);

    constructor(
        private readonly em: EntityManager,
        private readonly chatbotRepository: ChatbotRepository,
        private readonly chatbotCacheService: ChatbotCacheService,
        private readonly accountRepository: AccountRepository
    ) {}

    findAll(
        find?: FilterQuery<ChatbotEntity>,
        options?: IDatabaseFindAllOptions
    ): Promise<ChatbotEntity[]> {
        return this.chatbotRepository.find(find, options);
    }

    getTotal(
        find?: FilterQuery<ChatbotEntity>,
        options?: IDatabaseGetTotalOptions
    ): Promise<number> {
        return this.chatbotRepository.getTotal(find, options);
    }

    findOneById(
        id: string,
        options?: IDatabaseOptions
    ): Promise<ChatbotEntity> {
        if (!id) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'chatbot.error.notFound',
            });
        }
        return this.chatbotRepository.findOne(
            {
                id,
                deletedAt: null,
            },
            options
        );
    }

    findOne(
        find?: FilterQuery<ChatbotEntity>,
        options?: IDatabaseOptions
    ): Promise<ChatbotEntity> {
        return this.chatbotRepository.findOne(find, options);
    }

    findOneWithAccounts(id: string, options?: IDatabaseOptions) {
        // TODO: need update the method
        if (!id) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'chatbot.error.notFound',
            });
        }
        return this.chatbotRepository.findOne(
            {
                id,
                deletedAt: null,
            },
            options
        );
    }

    /**
     * Decides what to write to agentProfile / extraInstructions /
     * generalKnowledge. Builder bots always get a compiled prompt; a partial
     * update never wipes their profile. Bots without a profile keep their
     * prompt: Extra instructions carries the old text (forms prefill it), and
     * old clients may still send generalKnowledge directly.
     */
    resolvePromptFields(
        input: {
            agentProfile?: unknown;
            extraInstructions?: string;
            generalKnowledge?: string;
        },
        existing?: {
            agentProfile?: AgentProfile | null;
            extraInstructions?: string | null;
        }
    ): {
        agentProfile?: AgentProfile;
        extraInstructions?: string;
        generalKnowledge?: string;
    } {
        if (input.agentProfile !== undefined && input.agentProfile !== null) {
            const parsed = agentProfileSchema.safeParse(input.agentProfile);
            if (!parsed.success) {
                throw new BadRequestException({
                    statusCode: ENUM_REQUEST_STATUS_CODE_ERROR.VALIDATION,
                    message: 'chatbot.error.invalidAgentProfile',
                });
            }
            const extra =
                input.extraInstructions ??
                existing?.extraInstructions ??
                undefined;
            return {
                agentProfile: parsed.data,
                ...(extra !== undefined ? { extraInstructions: extra } : {}),
                generalKnowledge: compilePrompt(parsed.data, {
                    extraInstructions: extra,
                }),
            };
        }
        if (existing?.agentProfile) {
            if (input.extraInstructions === undefined) return {};
            return {
                extraInstructions: input.extraInstructions,
                generalKnowledge: compilePrompt(existing.agentProfile, {
                    extraInstructions: input.extraInstructions,
                }),
            };
        }
        if (input.extraInstructions !== undefined) {
            return {
                extraInstructions: input.extraInstructions,
                generalKnowledge: input.extraInstructions,
            };
        }
        return input.generalKnowledge !== undefined
            ? { generalKnowledge: input.generalKnowledge }
            : {};
    }

    /**
     * Builds the entity fields for a new chatbot from the create DTO,
     * deriving `modelProvider` from the OpenRouter model id prefix
     * (e.g. `anthropic/claude-sonnet-4.5` -> `anthropic`) since the
     * client no longer sends it explicitly.
     */
    buildCreateEntity(
        createDto: ChatbotCreateRequestDto
    ): ChatbotCreateEntityFields {
        const { accounts, ...fieldsWithoutAccounts } = createDto;
        const modelProvider = fieldsWithoutAccounts.modelTextName.split(
            '/'
        )[0] as ENUM_CHATBOT_MODEL_PROVIDER;
        const promptFields = this.resolvePromptFields(fieldsWithoutAccounts);
        // SWC emits declared DTO fields as own `undefined` properties; left
        // in, they would overwrite ChatbotEntity's defaults (autoRead, ...).
        const sentFields = Object.fromEntries(
            Object.entries(fieldsWithoutAccounts).filter(
                ([, value]) => value !== undefined
            )
        );

        // The spread below merges `agentProfile?: Record<string, unknown>`
        // (the DTO) with `agentProfile?: AgentProfile` (resolvePromptFields);
        // TS widens optional-property spreads to a union, so the assertion
        // below just re-states the method's own declared return type.
        return {
            ...sentFields,
            ...promptFields,
            modelProvider,
        } as ChatbotCreateEntityFields;
    }

    /**
     * Guards against linking a chatbot to another workspace's accounts:
     * every id in `accountIds` must resolve to an AccountEntity owned by
     * `workspaceId`, otherwise the id is treated as if it doesn't exist.
     */
    private async assertAccountsBelongToWorkspace(
        accountIds: string[],
        workspaceId: string
    ): Promise<void> {
        if (accountIds.length === 0) {
            return;
        }

        const uniqueIds = [...new Set(accountIds)];
        const found = await this.em.find(AccountEntity, {
            id: { $in: uniqueIds },
            workspace: workspaceId,
        });

        if (found.length !== uniqueIds.length) {
            throw new BadRequestException({
                statusCode: ENUM_CHATBOT_STATUS_CODE_ERROR.ACCOUNTS_NOT_FOUND,
                message: 'chatbot.error.accountsNotFound',
            });
        }
    }

    /**
     * create/update replace the whole account list and cannot report a
     * skipped id, so an account another live chatbot owns fails the call
     * instead of being moved. linkBatchAccounts applies the same rule but
     * skips and reports instead.
     */
    private async assertAccountsNotTaken(
        accountIds: string[],
        chatbotId?: string
    ): Promise<void> {
        if (accountIds.length === 0) {
            return;
        }

        const accounts = await this.accountRepository.find(
            {
                id: { $in: [...new Set(accountIds)] },
            } as FilterQuery<AccountEntity>,
            { populate: ['chatbot'] }
        );
        const taken = accounts.some(account =>
            this.isOwnedByAnotherChatbot(account, chatbotId)
        );

        if (taken) {
            throw new BadRequestException({
                statusCode: ENUM_CHATBOT_STATUS_CODE_ERROR.ACCOUNTS_TAKEN,
                message: 'chatbot.error.accountsTaken',
            });
        }
    }

    private isOwnedByAnotherChatbot(
        account: AccountEntity,
        chatbotId?: string
    ): boolean {
        const owner = account.chatbot;
        return !!owner && owner.id !== chatbotId && !owner.deletedAt;
    }

    async create(
        createDto: ChatbotCreateRequestDto,
        options?: IDatabaseCreateOptions & { actionBy?: string }
    ): Promise<ChatbotEntity> {
        // Extract accounts if provided and convert IDs to references
        const accountIds = createDto.accounts || [];
        await this.assertAccountsBelongToWorkspace(
            accountIds,
            createDto.workspace
        );
        await this.assertAccountsNotTaken(accountIds);

        const entityFields = this.buildCreateEntity(createDto);

        // Create entity without accounts first
        const entity = plainToInstance(ChatbotEntity, entityFields);

        // Create the chatbot
        const chatbot = await this.chatbotRepository.create<ChatbotEntity>(
            entity,
            options
        );

        // Link accounts if provided
        for (const accountId of accountIds) {
            chatbot.accounts.add(
                this.em.getReference(AccountEntity, accountId)
            );
        }

        // apps/ai may already hold a stale miss for this id; drop it.
        await this.chatbotCacheService.invalidate(chatbot.id);

        return chatbot;
    }

    async update(
        repository: ChatbotEntity,
        updateDto: ChatbotUpdateRequestDto,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<ChatbotEntity> {
        if (!repository) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'chatbot.error.notFound',
            });
        }

        // Derive modelProvider from the OpenRouter id when the model changes,
        // since the client no longer sends modelProvider explicitly.
        const modelProviderUpdate = updateDto.modelTextName
            ? {
                  modelProvider: updateDto.modelTextName.split(
                      '/'
                  )[0] as ENUM_CHATBOT_MODEL_PROVIDER,
              }
            : {};

        // Accounts never go through assign; the collection is touched only
        // for a non-empty list, so `accounts: []` can never clear it.
        const { accounts: accountIds, ...assignableFields } = updateDto;
        const hasAccountUpdates =
            Array.isArray(accountIds) && accountIds.length > 0;

        // Take the prompt keys out; resolvePromptFields decides what to
        // write so the compiled prompt stays in step with the profile.
        const {
            agentProfile: _agentProfile,
            extraInstructions: _extraInstructions,
            generalKnowledge: _generalKnowledge,
            ...otherFields
        } = assignableFields;
        const promptFields = this.resolvePromptFields(assignableFields, {
            agentProfile: repository.agentProfile,
            extraInstructions: repository.extraInstructions,
        });

        if (hasAccountUpdates) {
            await this.assertAccountsBelongToWorkspace(
                accountIds ?? [],
                repository.workspace.id
            );
            await this.assertAccountsNotTaken(accountIds ?? [], repository.id);
        }

        wrap(repository).assign(
            { ...otherFields, ...promptFields, ...modelProviderUpdate },
            { em: this.chatbotRepository.getEntityManager() }
        );

        if (hasAccountUpdates) {
            // Update accounts
            if (!repository.accounts) {
                repository.accounts = new Collection(repository);
            }

            // Clear existing accounts and add new ones
            repository.accounts.removeAll();
            for (const accountId of accountIds ?? []) {
                repository.accounts.add(
                    this.em.getReference(AccountEntity, accountId)
                );
            }
        }

        const saved = await this.chatbotRepository.save(repository, options);
        // apps/ai caches this config (model, prompt, guardrails) per chatbot.
        await this.chatbotCacheService.invalidate(saved.id);
        return saved;
    }

    async softDelete(
        repository: ChatbotEntity,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<ChatbotEntity> {
        if (!repository) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'chatbot.error.notFound',
            });
        }
        // Frees the deleted chatbot's channels (account.chatbot = null) in
        // the same flush, so they can be linked to another chatbot.
        if (!repository.accounts.isInitialized()) {
            await repository.accounts.init();
        }
        repository.accounts.removeAll();
        repository.deletedAt = new Date();
        return this.chatbotRepository.save(repository, options);
    }

    async deleteMany(
        find?: Record<string, any>,
        options?: IDatabaseDeleteManyOptions
    ): Promise<boolean> {
        const result = await this.chatbotRepository.deleteMany(find, options);
        return !!(result && (result as any).deletedCount > 0);
    }

    // Shared by mapList/mapDetails: strips MikroORM's entity wrapper and
    // maps through the given response DTO's @Expose()d fields only.
    private toResponseDto<T>(dtoClass: new () => T, chatbot: ChatbotEntity): T {
        return plainToInstance(dtoClass, wrap(chatbot).toObject(), {
            excludeExtraneousValues: true,
        });
    }

    mapList(chatbots: ChatbotEntity[]): ChatbotListResponseDto[] {
        return chatbots.map(chatbot =>
            this.toResponseDto(ChatbotListResponseDto, chatbot)
        );
    }

    mapDetails(chatbot: ChatbotEntity): ChatbotGetDetailResponseDto {
        return this.toResponseDto(ChatbotGetDetailResponseDto, chatbot);
    }

    async active(
        repository: ChatbotEntity,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<boolean> {
        if (repository.status === ENUM_CHATBOT_STATUS.ACTIVE) {
            return Promise.resolve(true);
        }
        repository.status = ENUM_CHATBOT_STATUS.ACTIVE;
        await this.chatbotRepository.save(repository, options);
        return true;
    }

    async inactive(
        repository: ChatbotEntity,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<boolean> {
        if (repository.status === ENUM_CHATBOT_STATUS.INACTIVE) {
            return Promise.resolve(true);
        }
        repository.status = ENUM_CHATBOT_STATUS.INACTIVE;
        await this.chatbotRepository.save(repository, options);
        return true;
    }

    async archive(
        repository: ChatbotEntity,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<boolean> {
        if (repository.status === ENUM_CHATBOT_STATUS.ARCHIVED) {
            return Promise.resolve(true);
        }
        repository.status = ENUM_CHATBOT_STATUS.ARCHIVED;
        await this.chatbotRepository.save(repository, options);
        return true;
    }

    async unarchive(
        repository: ChatbotEntity,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<boolean> {
        if (repository.status !== ENUM_CHATBOT_STATUS.ARCHIVED) {
            return Promise.resolve(true);
        }
        repository.status = ENUM_CHATBOT_STATUS.INACTIVE;
        await this.chatbotRepository.save(repository, options);
        return true;
    }

    async unlinkAccount(
        repository: ChatbotEntity,
        accountId: string,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<boolean> {
        if (!repository) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'chatbot.error.notFound',
            });
        }

        if (repository.accounts) {
            const accountToRemove = repository.accounts
                .getItems()
                .find(acc => acc.id === accountId);
            if (accountToRemove) {
                repository.accounts.remove(accountToRemove);
                await this.chatbotRepository.save(repository, options);
            }
        }

        return true;
    }

    /**
     * Links accounts to this chatbot, refusing to move one that already
     * belongs to a different chatbot instead of silently reassigning it.
     * `syncAccount` upserts by `externalId`, so a client (an OAuth/Telegram
     * link response, or a stale "Use an existing channel" list) can be
     * handed an id it does not actually own. create/update refuse the same
     * ids through assertAccountsNotTaken.
     */
    async linkBatchAccounts(
        chatbot: ChatbotEntity,
        accountIds: string[],
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<IChatbotLinkAccountsResult> {
        await this.assertAccountsBelongToWorkspace(
            accountIds,
            chatbot.workspace.id
        );

        if (!chatbot.accounts) {
            chatbot.accounts = new Collection(chatbot);
        }

        // The chatbot is loaded without its accounts collection, so initialize
        // it before reading — getItems() throws on an uninitialized collection.
        if (!chatbot.accounts.isInitialized()) {
            await chatbot.accounts.init();
        }

        const existingIds = chatbot.accounts.getItems().map(acc => acc.id);
        const uniqueIds = Array.from(new Set(accountIds));

        // Loaded fresh from the database (never trusted from the client),
        // scoped to this chatbot's own workspace.
        // The owner chatbot is populated so a soft-deleted owner (whose
        // accounts were never unlinked) counts as free.
        const accounts = await this.accountRepository.find(
            {
                id: { $in: uniqueIds },
                workspace: chatbot.workspace.id,
            } as FilterQuery<AccountEntity>,
            { populate: ['chatbot'] }
        );
        const accountById = new Map(accounts.map(acc => [acc.id, acc]));

        const linked: string[] = [];
        const skipped: IChatbotLinkAccountsResult['skipped'] = [];
        let changed = false;

        for (const id of uniqueIds) {
            const account = accountById.get(id);
            // Unreachable after the workspace assert above; kept as a guard.
            if (!account) {
                continue;
            }

            if (this.isOwnedByAnotherChatbot(account, chatbot.id)) {
                skipped.push({ id: account.id, name: account.name });
                continue;
            }

            if (!existingIds.includes(id)) {
                chatbot.accounts.add(account);
                changed = true;
            }
            linked.push(id);
        }

        if (changed) {
            await this.chatbotRepository.save(chatbot, options);
        }

        return { linked, skipped };
    }

    async unlinkBatchAccounts(
        chatbot: ChatbotEntity,
        accountIds: string[],
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<ChatbotEntity> {
        if (!chatbot.accounts) {
            return chatbot;
        }

        // The chatbot is loaded without its accounts collection, so initialize
        // it before reading — getItems() throws on an uninitialized collection.
        if (!chatbot.accounts.isInitialized()) {
            await chatbot.accounts.init();
        }

        const accountsToRemove = chatbot.accounts
            .getItems()
            .filter(acc => accountIds.includes(acc.id));

        if (accountsToRemove.length > 0) {
            accountsToRemove.forEach(acc => {
                chatbot.accounts.remove(acc);
            });
            return this.chatbotRepository.save(chatbot, options);
        }

        return chatbot;
    }

    async clone(
        sourceId: string,
        workspaceId: string,
        dto: CloneChatbotRequestDto,
        options?: IDatabaseSaveOptions & { actionBy?: string }
    ): Promise<ChatbotEntity> {
        const source = await this.chatbotRepository.findOne({
            id: sourceId,
            workspace: workspaceId,
            deletedAt: null,
        });

        if (!source) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'chatbot.error.notFound',
            });
        }

        const cloneName = dto.name || `${source.name} (Copy)`;
        const cloneAvatar = dto.avatar ?? source.avatar;

        const em = this.chatbotRepository.getEntityManager();

        const cloned = em.create(ChatbotEntity, {
            name: cloneName,
            avatar: cloneAvatar,
            generalKnowledge: source.generalKnowledge,
            agentProfile: source.agentProfile,
            extraInstructions: source.extraInstructions,
            workspace: em.getReference(WorkspaceEntity, workspaceId),
            typingIndicator: source.typingIndicator,
            autoRead: source.autoRead,
            abandonedIntentFollowup: source.abandonedIntentFollowup,
            status: ENUM_CHATBOT_STATUS.INACTIVE,
            type: source.type,
            primaryLanguage: source.primaryLanguage,
            deferedLanguage: source.deferedLanguage,
            welcomeMessage: source.welcomeMessage,
            fallbackMessage: source.fallbackMessage,
            modelProvider: source.modelProvider,
            modelTextName: source.modelTextName,
            modelTemperature: source.modelTemperature,
            maxTokens: source.maxTokens,
            // Spend caps travel with the clone: copying a capped bot into an
            // uncapped one silently widens what it may spend.
            dailyTokenCap: source.dailyTokenCap,
            monthlyTokenCap: source.monthlyTokenCap,
            handoffFallbackThreshold: source.handoffFallbackThreshold,
            handoffMessage: source.handoffMessage,
            handoffKeywords: source.handoffKeywords,
            guardrailEnabled: source.guardrailEnabled,
            guardrailModelEnabled: source.guardrailModelEnabled,
            guardrailCustomInstruction: source.guardrailCustomInstruction,
            guardrailEscalateOnBlock: source.guardrailEscalateOnBlock,
            followupRules: source.followupRules,
            timezone: source.timezone,
        });

        // Persist without flushing so the chatbot row and every junction row
        // commit together in a single flush (transaction) — a mid-way failure
        // leaves no orphaned half-cloned bot. cloned.id is a client-generated
        // uuid, so it's already available for the junction rows below.
        em.persist(cloned);

        if (dto.cloneTools !== false) {
            const sourceTools = await em.find(ChatbotToolEntity, {
                chatbot: source.id,
                deleted: false,
            });

            for (const ct of sourceTools) {
                em.create(ChatbotToolEntity, {
                    chatbot: cloned.id,
                    tool: ct.tool,
                    enabled: ct.enabled,
                    enabledActions: ct.enabledActions,
                });
            }
        }

        // Skills are the agent's know-how, so a clone answers like its source
        // does; the attach rows are per (chatbot, skill) and safe to copy (#AGT-C20).
        const sourceSkills = await em.find(ChatbotSkillEntity, {
            chatbot: source.id,
            deleted: false,
        });

        for (const cs of sourceSkills) {
            em.create(ChatbotSkillEntity, {
                chatbot: cloned.id,
                skill: cs.skill,
                enabled: cs.enabled,
            });
        }

        if (dto.cloneKnowledgeItems !== false) {
            const sourceItems = await em.find(ChatbotKnowledgeItemEntity, {
                chatbot: source.id,
                deletedAt: null,
            });

            for (const ci of sourceItems) {
                em.create(ChatbotKnowledgeItemEntity, {
                    chatbot: cloned.id,
                    knowledgeItem: ci.knowledgeItem,
                    isActive: ci.isActive,
                    priority: ci.priority,
                });
            }
        }

        if (dto.cloneRags !== false) {
            const sourceRags = await em.find(RAGEntity, {
                chatbot: source.id,
                workspace: workspaceId,
                deletedAt: null,
            });

            for (const rag of sourceRags) {
                em.create(RAGEntity, {
                    chatbot: cloned.id,
                    workspace: em.getReference(WorkspaceEntity, workspaceId),
                    attachment: rag.attachment,
                    status: ENUM_RAG_STATUS.PENDING,
                });
            }
        }

        await em.flush();

        return cloned;
    }
}
