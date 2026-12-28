import { Injectable, Logger } from '@nestjs/common';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '../enums/knowledge-base-item-status.enum';
import {
    KNOWLEDGE_LINK_UPDATE_BATCH,
    KNOWLEDGE_LINK_UPDATE_DAYS,
} from '../constants/knowledge-ingest.constant';
import { KnowledgeItemRepository } from '../repository/repositories/knowledge-item.repository';
import { KnowledgeItemEntity } from '../repository/entities/knowledge-item.entity';
import { KnowledgeIngestService } from './knowledge-ingest.service';
import { KnowledgeItemService } from './knowledge-item.service';

/**
 * Reads shared files (Google Sheets, Docs, Slides) again: once a week on its
 * own, and when the owner taps "Cập nhật ngay" or "Thử lại".
 */
@Injectable()
export class KnowledgeLinkUpdateService {
    private readonly logger = new Logger(KnowledgeLinkUpdateService.name);

    constructor(
        private readonly knowledgeItemRepository: KnowledgeItemRepository,
        private readonly knowledgeItemService: KnowledgeItemService,
        private readonly knowledgeIngestService: KnowledgeIngestService
    ) {}

    /** Whether the item holds a shared file that was read and can be updated. */
    canUpdate(item: KnowledgeItemEntity): boolean {
        return (
            item.status === ENUM_KNOWLEDGE_BASE_ITEM_STATUS.COMPLETED &&
            !!item.metadata?.link
        );
    }

    /** The owner asked: read it now, and start weekly updates again. */
    async request(item: KnowledgeItemEntity): Promise<void> {
        if (item.metadata?.linkPaused) {
            const { linkPaused: _paused, ...metadata } = item.metadata;
            await this.knowledgeItemService.updateStatus(item.id, {
                status: item.status,
                metadata,
            });
        }
        // Named per item and minute: a double tap queues one update, so two
        // updates of the same file never run side by side.
        const minute = new Date().toISOString().slice(0, 16).replace(/\D/g, '');
        await this.knowledgeIngestService.enqueueLinkUpdate(
            item.id,
            `kb-link-update-${item.id}-${minute}`
        );
    }

    /** Queues every shared file not read for a week, except paused ones. */
    async enqueueDue(now = new Date()): Promise<number> {
        const checkedBefore = new Date(
            now.getTime() - KNOWLEDGE_LINK_UPDATE_DAYS * 24 * 60 * 60 * 1000
        );
        const ids = await this.knowledgeItemRepository.findLinkIdsDueForUpdate(
            checkedBefore,
            KNOWLEDGE_LINK_UPDATE_BATCH
        );
        // Named per item and day: a second API instance running the same
        // schedule queues nothing new.
        const day = now.toISOString().slice(0, 10);
        for (const id of ids) {
            await this.knowledgeIngestService.enqueueLinkUpdate(
                id,
                `kb-link-update-${id}-${day}`
            );
        }
        this.logger.log(`queued ${ids.length} shared file updates`);
        return ids.length;
    }
}
