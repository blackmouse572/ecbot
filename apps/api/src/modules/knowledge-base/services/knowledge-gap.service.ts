import { MessageService } from '@app/common/message/services/message.service';
import {
    IDatabaseFindAllOptions,
    IDatabaseUpdateOptions,
} from '@app/common/database/interfaces/database.interface';
import { ENUM_APP_STATUS_CODE_ERROR } from '@app/app/enums/app.status-code.enum';
import { ChatbotEntity } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import { Injectable, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
    KNOWLEDGE_GAP_FAQ_TITLE_KEY,
    KNOWLEDGE_ITEM_FAQ_METADATA,
} from '../constants/knowledge-gap.constant';
import { KnowledgeGapResponseDto } from '../dtos/response/knowledge-gap.response.dto';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '../enums/knowledge-base-item-status.enum';
import { ENUM_KNOWLEDGE_BASE_ITEM_TYPE } from '../enums/knowledge-base-item-type.enum';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '../enums/knowledge-gap-status.enum';
import { KnowledgeGapEntity } from '../repository/entities/knowledge-gap.entity';
import { ChatbotKnowledgeItemRepository } from '../repository/repositories/chatbot-knowledge-item.repository';
import { KnowledgeGapRepository } from '../repository/repositories/knowledge-gap.repository';
import { KnowledgeItemRepository } from '../repository/repositories/knowledge-item.repository';
import { ChatbotKnowledgeItemService } from './chatbot-knowledge-item.service';
import { KnowledgeBaseService } from './knowledge-base.service';
import { KnowledgeItemService } from './knowledge-item.service';

/**
 * Questions the agent could not answer ("Thiếu kiến thức"). The owner's
 * answer goes into one "Câu hỏi thường gặp" TEXT item per agent, one
 * paragraph per question, which the ai service chunks one pair at a time.
 */
@Injectable()
export class KnowledgeGapService {
    constructor(
        private readonly gapRepository: KnowledgeGapRepository,
        private readonly linkRepository: ChatbotKnowledgeItemRepository,
        private readonly knowledgeItemRepository: KnowledgeItemRepository,
        private readonly knowledgeBaseService: KnowledgeBaseService,
        private readonly knowledgeItemService: KnowledgeItemService,
        private readonly chatbotKnowledgeItemService: ChatbotKnowledgeItemService,
        private readonly messageService: MessageService
    ) {}

    /** Open questions; with a conversation, only the ones it asked. */
    async listOpen(
        workspaceId: string,
        options?: IDatabaseFindAllOptions,
        conversationId?: string
    ): Promise<[KnowledgeGapResponseDto[], number]> {
        const [gaps, total] = await Promise.all([
            this.gapRepository.findOpenByWorkspace(
                workspaceId,
                options,
                conversationId
            ),
            this.gapRepository.countOpenByWorkspace(
                workspaceId,
                conversationId
            ),
        ]);
        return [this.mapList(gaps), total];
    }

    /** Conversations that asked an open question, as a conversation `find` fragment. */
    openConversationFilter(workspaceId: string): Record<string, any> {
        return this.gapRepository.openConversationFilter(workspaceId);
    }

    async answer(
        workspaceId: string,
        gapId: string,
        answer: string,
        userId: string
    ): Promise<void> {
        const gap = await this.findOpenOrFail(workspaceId, gapId);
        const entry = `${gap.question.trim()}\n${this.oneParagraph(answer)}`;
        const options = { actionBy: userId };

        const faq = await this.linkRepository.findFaqItem(gap.chatbot.id);
        if (!faq) {
            await this.createFaqItem(workspaceId, gap.chatbot, entry, userId);
            await this.markHandled(
                gap.id,
                ENUM_KNOWLEDGE_GAP_STATUS.ADDED,
                options
            );

            return;
        }

        // Two answers saved together take turns on the item's row, so
        // neither pair is lost, and the question is marked in the same
        // transaction.
        await this.knowledgeItemRepository.withLock(
            faq.id,
            async (item, em) => {
                await this.markHandled(
                    gap.id,
                    ENUM_KNOWLEDGE_GAP_STATUS.ADDED,
                    {
                        ...options,
                        em,
                    }
                );

                const current = item.content?.trim() ?? '';
                // A retry after a failed ingest must not add the pair twice.
                const content = current.includes(entry)
                    ? current
                    : [current, entry].filter(Boolean).join('\n\n');
                await this.knowledgeItemService.update(
                    item.id,
                    { content },
                    { ...options, em }
                );
            }
        );

        // Processed after the commit, so the ingest reads the new content.
        await this.knowledgeItemService.update(
            faq.id,
            { status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY },
            options
        );
    }

    async dismiss(
        workspaceId: string,
        gapId: string,
        userId: string
    ): Promise<void> {
        const gap = await this.findOpenOrFail(workspaceId, gapId);
        await this.markHandled(gap.id, ENUM_KNOWLEDGE_GAP_STATUS.DISMISSED, {
            actionBy: userId,
        });
    }

    mapList(gaps: KnowledgeGapEntity[]): KnowledgeGapResponseDto[] {
        return plainToInstance(KnowledgeGapResponseDto, gaps, {
            excludeExtraneousValues: true,
        });
    }

    private async createFaqItem(
        workspaceId: string,
        chatbot: ChatbotEntity,
        content: string,
        userId: string
    ): Promise<void> {
        const [knowledgeBase] =
            await this.knowledgeBaseService.findAllActive(workspaceId);
        if (!knowledgeBase) {
            throw new NotFoundException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'knowledgeBase.error.notFound',
            });
        }

        const options = { actionBy: userId };
        const item = await this.knowledgeItemService.create(
            {
                knowledgeBase: knowledgeBase.id,
                workspace: workspaceId,
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
                // The item is the agent's, so its title follows the agent.
                title: this.messageService.setMessage(
                    KNOWLEDGE_GAP_FAQ_TITLE_KEY,
                    { customLanguage: chatbot.primaryLanguage }
                ),
                content,
                metadata: { ...KNOWLEDGE_ITEM_FAQ_METADATA },
            },
            options
        );
        // Linked before it is processed: the ingest reads the links.
        await this.chatbotKnowledgeItemService.linkItem(
            chatbot.id,
            item.id,
            options
        );
        await this.knowledgeItemService.update(
            item.id,
            { status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY },
            options
        );
    }

    /** Moves an open question on; fails when another request already did. */
    private async markHandled(
        gapId: string,
        status: ENUM_KNOWLEDGE_GAP_STATUS,
        options: IDatabaseUpdateOptions
    ): Promise<void> {
        const updated = await this.gapRepository.updateRaw(
            { id: gapId, status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN },
            { status },
            options
        );
        if (updated === 0) throw this.notFound();
    }

    private async findOpenOrFail(
        workspaceId: string,
        gapId: string
    ): Promise<KnowledgeGapEntity> {
        const gap = await this.gapRepository.findOpenInWorkspace(
            workspaceId,
            gapId
        );
        if (!gap) throw this.notFound();

        return gap;
    }

    private notFound(): NotFoundException {
        return new NotFoundException({
            statusCode: ENUM_APP_STATUS_CODE_ERROR.NOT_FOUND,
            message: 'knowledgeGap.error.notFound',
        });
    }

    /** A blank line would split the answer from its question. */
    private oneParagraph(text: string): string {
        return text.trim().replace(/\n\s*\n+/g, '\n');
    }
}
