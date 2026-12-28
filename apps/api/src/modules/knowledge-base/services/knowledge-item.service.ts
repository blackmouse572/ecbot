import {
    IDatabaseCreateOptions,
    IDatabaseDeleteOptions,
    IDatabaseFindAllOptions,
    IDatabaseGetTotalOptions,
    IDatabaseOptions,
    IDatabaseSoftDeleteOptions,
    IDatabaseUpdateOptions,
} from '@app/common/database/interfaces/database.interface';
import {
    EntityManager,
    FilterQuery,
    FindAllOptions,
} from '@mikro-orm/postgresql';
import {
    BadRequestException,
    ConflictException,
    HttpStatus,
    Injectable,
    Logger,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { AwsS3Entity } from '@app/modules/aws/repository/entities/aws.s3.entity';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '../enums/knowledge-base-item-status.enum';
import { ENUM_KNOWLEDGE_BASE_ITEM_TYPE } from '../enums/knowledge-base-item-type.enum';
import { KnowledgeItemEntity } from '../repository/entities/knowledge-item.entity';
import { KnowledgeItemTagEntity } from '../repository/entities/knowledge-item-tag.entity';
import { KnowledgeItemRepository } from '../repository/repositories/knowledge-item.repository';
import { KnowledgeItemTagRepository } from '../repository/repositories/knowledge-item-tag.repository';
import { KnowledgeItemFolderRepository } from '../repository/repositories/knowledge-item-folder.repository';
import { KnowledgeItemResponseDto } from '../dtos/response/knowledge-item.response.dto';
import { KnowledgeItemFolderEntity } from '../repository/entities/knowledge-item-folder.entity';
import { KnowledgeBaseEntity } from '../repository/entities/knowledge-base.entity';
import { KnowledgeItemTagService } from './knowledge-item-tag.service';
import { KnowledgeItemShortResponseDto } from '../dtos/response/knowledge-item-short.response.dto';
import { KnowledgeIngestService } from './knowledge-ingest.service';
import {
    assertCanSend,
    sendFields,
    withoutSendFields,
} from '../utils/knowledge-upload.util';
import { ENUM_APP_STATUS_CODE_ERROR } from 'src/app/enums/app.status-code.enum';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from 'src/common/pagination/enums/pagination.enum';
import { RagSyncService } from './rag-sync.service';
import { KnowledgeStorageQuotaService } from './knowledge-storage-quota.service';
import {
    KNOWLEDGE_ITEM_BATCH_FILTER_MAX,
    KnowledgeItemFilterRequestDto,
} from '../dtos/request/knowledge-item.filter.request.dto';
import { DatabaseHelperQueryContain } from '@app/common/database/decorators/database.decorator';

@Injectable()
export class KnowledgeItemService {
    private readonly logger = new Logger(KnowledgeItemService.name);

    constructor(
        private readonly em: EntityManager,
        private readonly knowledgeItemRepository: KnowledgeItemRepository,
        private readonly knowledgeItemTagRepository: KnowledgeItemTagRepository,
        private readonly knowledgeItemFolderRepository: KnowledgeItemFolderRepository,
        private readonly knowledgeItemTagService: KnowledgeItemTagService,
        private readonly knowledgeIngestService: KnowledgeIngestService,
        private readonly ragSyncService: RagSyncService,
        private readonly storageQuota: KnowledgeStorageQuotaService
    ) {}

    async find(
        find?: FilterQuery<KnowledgeItemEntity>,
        options?: IDatabaseFindAllOptions
    ): Promise<KnowledgeItemEntity[]> {
        return this.knowledgeItemRepository.find(find, options);
    }

    /**
     * The items a batch request acts on: the listed `ids`, or every item of
     * `knowledgeBaseId` (in `workspaceId`) matching `filter`, newest first and
     * cut at KNOWLEDGE_ITEM_BATCH_FILTER_MAX.
     */
    async resolveBatchTarget(
        workspaceId: string,
        target: {
            ids?: string[];
            knowledgeBaseId?: string;
            filter?: KnowledgeItemFilterRequestDto;
        }
    ): Promise<{ ids: string[]; truncated: boolean }> {
        const { ids, knowledgeBaseId, filter } = target;

        if (ids && !filter) {
            return { ids, truncated: false };
        }
        if (ids || !filter || !knowledgeBaseId) {
            throw new BadRequestException({
                statusCode: HttpStatus.BAD_REQUEST,
                message: 'knowledgeItem.error.batchTarget',
            });
        }

        const where: FilterQuery<KnowledgeItemEntity> = {
            knowledgeBase: { id: knowledgeBaseId, workspace: workspaceId },
            deletedAt: null,
            ...(filter.type?.length && { type: { $in: filter.type } }),
            ...(filter.status?.length && { status: { $in: filter.status } }),
            ...(filter.tags?.length && { tags: { tag: { $in: filter.tags } } }),
            ...(filter.search?.trim() &&
                DatabaseHelperQueryContain('title', filter.search.trim(), {
                    ignoreCase: true,
                })),
        };
        const items = await this.knowledgeItemRepository.find(where, {
            limit: KNOWLEDGE_ITEM_BATCH_FILTER_MAX + 1,
            order: { createdAt: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC },
        });

        return {
            ids: items.slice(0, KNOWLEDGE_ITEM_BATCH_FILTER_MAX).map(i => i.id),
            truncated: items.length > KNOWLEDGE_ITEM_BATCH_FILTER_MAX,
        };
    }

    async findByKnowledgeBase(kbId: string): Promise<KnowledgeItemEntity[]> {
        return this.knowledgeItemRepository.findByKnowledgeBase(kbId);
    }

    async findByType(
        kbId: string,
        type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE
    ): Promise<KnowledgeItemEntity[]> {
        return this.knowledgeItemRepository.findByKnowledgeBaseAndType(
            kbId,
            type
        );
    }

    async findByStatus(
        kbId: string,
        status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS
    ): Promise<KnowledgeItemEntity[]> {
        return this.knowledgeItemRepository.findByKnowledgeBaseAndStatus(
            kbId,
            status
        );
    }

    async getTotal(
        find?: Record<string, any>,
        options?: IDatabaseGetTotalOptions
    ): Promise<number> {
        return this.knowledgeItemRepository.getTotal(find, options);
    }

    async findOneById(
        id: string,
        options?: IDatabaseOptions
    ): Promise<KnowledgeItemEntity | null> {
        return this.knowledgeItemRepository.findOneById(id, options);
    }

    async findOne(
        find: Record<string, any>,
        options?: IDatabaseOptions
    ): Promise<KnowledgeItemEntity | null> {
        return this.knowledgeItemRepository.findOne(find, options);
    }

    async create(
        payload: {
            knowledgeBase: string;
            type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE;
            title: string;
            content?: string;
            folder?: KnowledgeItemFolderEntity;
            tags?: string[];
            metadata?: Record<string, any>;
            attachment?: AwsS3Entity;
            /** The workspace owning `knowledgeBase`; its plan's storage is checked. */
            workspace: string;
        },
        options?: IDatabaseCreateOptions
    ): Promise<KnowledgeItemEntity> {
        const em = options?.em ?? this.em;
        await this.storageQuota.assertCanSaveContent(
            payload.workspace,
            payload.type,
            payload.content
        );

        return em.transactional(async transactionalEm => {
            const item = new KnowledgeItemEntity();
            item.knowledgeBase = transactionalEm.getReference(
                KnowledgeBaseEntity,
                payload.knowledgeBase
            );
            item.type = payload.type;
            item.title = payload.title;
            item.content = payload.content;
            item.folder = payload.folder
                ? transactionalEm.getReference(
                      KnowledgeItemFolderEntity,
                      payload.folder.id
                  )
                : undefined;
            item.metadata = payload.metadata;
            item.attachment = payload.attachment;
            item.status = ENUM_KNOWLEDGE_BASE_ITEM_STATUS.DRAFT;
            item.createdBy = options?.actionBy;

            await transactionalEm.persist(item).flush();

            // Add tags in batch if provided
            if (payload.tags && payload.tags.length > 0) {
                for (const tag of payload.tags) {
                    const tagEntity =
                        await this.knowledgeItemTagService.findOneOrCreate(
                            { knowledgeItem: item.id, tag },
                            { em: transactionalEm }
                        );
                    item.tags.add(tagEntity);
                }
                await transactionalEm.flush();
            }

            return item;
        });
    }

    async update(
        id: string,
        payload: {
            title?: string;
            content?: string;
            metadata?: Record<string, any>;
            status?: ENUM_KNOWLEDGE_BASE_ITEM_STATUS;
            errorMessage?: string | null;
            processedAt?: Date;
            tags?: string[];
            /** A PDF File the agent may also send to customers. */
            sendable?: boolean;
        },
        options?: IDatabaseUpdateOptions
    ): Promise<KnowledgeItemEntity> {
        const em = options?.em ?? this.em;
        let reprocess = false;

        const item = await em.transactional(async transactionalEm => {
            const item = await transactionalEm.findOneOrFail(
                KnowledgeItemEntity,
                id,
                { populate: ['knowledgeBase'] }
            );

            if (
                payload.content !== undefined &&
                payload.content !== item.content
            ) {
                await this.storageQuota.assertCanSaveContent(
                    item.knowledgeBase.workspace.id,
                    item.type,
                    payload.content,
                    item.content
                );
            }
            if (payload.title !== undefined) {
                item.title = payload.title;
            }
            if (payload.content !== undefined) {
                item.content = payload.content;
            }
            // The send switch and its public copy change only through
            // `sendable` below, never through a metadata edit.
            const send = sendFields(item.metadata);
            if (payload.metadata !== undefined) {
                item.metadata = {
                    ...withoutSendFields(payload.metadata),
                    ...send,
                };
            }
            if (payload.status !== undefined) {
                item.status = payload.status;
                // A non-FAILED status must never carry a stale failure message.
                if (
                    payload.status !== ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED &&
                    payload.errorMessage === undefined
                ) {
                    item.errorMessage = null;
                }
            }
            if (payload.errorMessage !== undefined) {
                item.errorMessage = payload.errorMessage;
            }
            if (payload.processedAt !== undefined) {
                item.processedAt = payload.processedAt;
            }
            if (
                payload.sendable !== undefined &&
                payload.sendable !== (send.sendable === true)
            ) {
                assertCanSend(item.type, item.attachment?.mime);
                // A running ingest writes back the metadata it started with,
                // which would undo the switch: wait for it to finish.
                if (
                    item.status === ENUM_KNOWLEDGE_BASE_ITEM_STATUS.PROCESSING
                ) {
                    throw new ConflictException({
                        statusCode: ENUM_APP_STATUS_CODE_ERROR.UNKNOWN,
                        message: 'knowledgeItem.error.processing',
                    });
                }
                // The public copy stays listed until the next ingest takes it
                // away, so turning sending off can still find it.
                item.metadata = {
                    ...(item.metadata ?? {}),
                    sendable: payload.sendable,
                };
                item.status = ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY;
                item.errorMessage = null;
                reprocess = true;
            }

            item.updatedBy = options?.actionBy;
            item.updatedAt = new Date();

            await transactionalEm.persist(item).flush();

            // Handle tags if provided
            if (payload.tags !== undefined) {
                const existingTags =
                    await this.knowledgeItemTagRepository.findByKnowledgeItem(
                        id
                    );
                existingTags.forEach(tag => transactionalEm.remove(tag));
                await transactionalEm.flush();

                for (const tag of payload.tags) {
                    const tagEntity =
                        await this.knowledgeItemTagService.findOneOrCreate(
                            { knowledgeItem: id, tag },
                            { em: transactionalEm }
                        );
                    item.tags.add(tagEntity);
                }
                await transactionalEm.flush();
            }

            return item;
        });

        if (
            reprocess ||
            payload.status === ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY
        ) {
            await this.knowledgeIngestService.enqueue(item.id);
        }

        return item;
    }

    /**
     * Lightweight status updater used by the RAG ingest processor.
     * Directly persists the entity without triggering side-effects
     * (e.g. the re-enqueue that `update` performs on READY status).
     */
    async updateStatus(
        id: string,
        payload: {
            status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS;
            errorMessage?: string | null;
            processedAt?: Date;
            metadata?: Record<string, any>;
            content?: string;
        }
    ): Promise<void> {
        const item = await this.em.findOneOrFail(KnowledgeItemEntity, id);
        item.status = payload.status;
        if (payload.errorMessage !== undefined) {
            item.errorMessage = payload.errorMessage;
        } else if (payload.status !== ENUM_KNOWLEDGE_BASE_ITEM_STATUS.FAILED) {
            // Non-FAILED statuses must never carry a stale failure message.
            item.errorMessage = null;
        }
        if (payload.processedAt !== undefined)
            item.processedAt = payload.processedAt;
        if (payload.metadata !== undefined) item.metadata = payload.metadata;
        if (payload.content !== undefined) item.content = payload.content;
        item.updatedAt = new Date();
        await this.em.persistAndFlush(item);
    }

    /**
     * Add `tags` to an item without touching the tags it already has (the
     * single-item `update` replaces them all).
     */
    async addTags(
        id: string,
        tags: string[],
        options?: IDatabaseCreateOptions
    ): Promise<void> {
        const em = options?.em ?? this.em;

        for (const tag of tags) {
            await this.knowledgeItemTagService.findOneOrCreate(
                { knowledgeItem: id, tag },
                { em }
            );
        }

        const item = await em.findOneOrFail(KnowledgeItemEntity, id);
        item.updatedBy = options?.actionBy
            ? em.getReference('UserEntity', options.actionBy)
            : item.updatedBy;
        item.updatedAt = new Date();
        await em.persist(item).flush();
    }

    async softDelete(
        id: string,
        options?: IDatabaseSoftDeleteOptions
    ): Promise<void> {
        const em = options?.em ?? this.em;

        const item = await em.findOneOrFail(KnowledgeItemEntity, id);

        item.deletedAt = new Date();
        item.deletedBy = options?.actionBy
            ? em.getReference('UserEntity', options.actionBy)
            : undefined;

        await em.persist(item).flush();

        // Notify apps/ai to remove RAG documents for this item (best-effort).
        // Not awaited, so a failure is caught here: left unhandled it would
        // exit the process.
        void this.ragSyncService
            .deleteByItem(item.id)
            .catch((err: unknown) =>
                this.logger.warn(
                    `RAG cleanup for deleted item ${item.id} not queued: ${(err as Error)?.message}`
                )
            );
    }

    async delete(id: string, options?: IDatabaseDeleteOptions): Promise<void> {
        await this.knowledgeItemRepository.delete({ id }, options);
    }

    async countByKnowledgeBase(kbId: string): Promise<number> {
        return this.knowledgeItemRepository.countByKnowledgeBase(kbId);
    }

    async getStorageUsageByKnowledgeBase(kbId: string): Promise<number> {
        return this.knowledgeItemRepository.getStorageUsageByKnowledgeBase(
            kbId
        );
    }

    mapGet(
        data: KnowledgeItemEntity,
        chatbotCount?: number
    ): KnowledgeItemResponseDto {
        return plainToInstance(
            KnowledgeItemResponseDto,
            {
                ...data,
                tags: data.tagArray,
                chatbotCount,
            },
            {
                excludeExtraneousValues: true,
            }
        );
    }

    mapShort(data: KnowledgeItemEntity): KnowledgeItemShortResponseDto {
        return plainToInstance(
            KnowledgeItemShortResponseDto,
            {
                ...data,
                tags: data.tagArray,
            },
            {
                excludeExtraneousValues: true,
            }
        );
    }

    /** `chatbotCounts` (from `countChatbotsByItems`) adds each item's agent count. */
    mapList(
        data: KnowledgeItemEntity[],
        chatbotCounts?: Map<string, number>
    ): KnowledgeItemResponseDto[] {
        return data.map(item =>
            this.mapGet(
                item,
                chatbotCounts ? (chatbotCounts.get(item.id) ?? 0) : undefined
            )
        );
    }
}
