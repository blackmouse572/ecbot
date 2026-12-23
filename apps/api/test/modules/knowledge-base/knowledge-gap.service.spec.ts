import { NotFoundException } from '@nestjs/common';
import { ENUM_KNOWLEDGE_BASE_ITEM_STATUS } from '../../../src/modules/knowledge-base/enums/knowledge-base-item-status.enum';
import { ENUM_KNOWLEDGE_BASE_ITEM_TYPE } from '../../../src/modules/knowledge-base/enums/knowledge-base-item-type.enum';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '../../../src/modules/knowledge-base/enums/knowledge-gap-status.enum';
import { KnowledgeGapService } from '../../../src/modules/knowledge-base/services/knowledge-gap.service';

describe('KnowledgeGapService ("Thiếu kiến thức" on the dashboard)', () => {
    const gapRepository = {
        findOpenInWorkspace: jest.fn(),
        updateRaw: jest.fn(),
        findOpenByWorkspace: jest.fn(),
        countOpenByWorkspace: jest.fn(),
    };
    const linkRepository = { findFaqItem: jest.fn() };
    const txEm = { tx: true };
    const lockedItem = { id: 'faq-1', content: '' as string | null };
    const knowledgeItemRepository = {
        withLock: jest.fn(
            (_id: string, work: (item: unknown, em: unknown) => unknown) =>
                work(lockedItem, txEm)
        ),
    };
    const knowledgeBaseService = { findAllActive: jest.fn() };
    const knowledgeItemService = { create: jest.fn(), update: jest.fn() };
    const chatbotKnowledgeItemService = { linkItem: jest.fn() };
    const messageService = { setMessage: jest.fn(() => 'Câu hỏi thường gặp') };
    let service: KnowledgeGapService;

    const gap = {
        id: 'gap-1',
        question: 'Shop có giao ra Phú Quốc không?',
        chatbot: { id: 'bot-1', primaryLanguage: 'vi' },
        status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
    };

    beforeEach(() => {
        jest.clearAllMocks();
        gapRepository.findOpenInWorkspace.mockResolvedValue(gap);
        gapRepository.updateRaw.mockResolvedValue(1);
        knowledgeBaseService.findAllActive.mockResolvedValue([{ id: 'kb-1' }]);
        knowledgeItemService.create.mockResolvedValue({ id: 'item-new' });
        linkRepository.findFaqItem.mockResolvedValue(null);
        service = new KnowledgeGapService(
            gapRepository as any,
            linkRepository as any,
            knowledgeItemRepository as any,
            knowledgeBaseService as any,
            knowledgeItemService as any,
            chatbotKnowledgeItemService as any,
            messageService as any
        );
    });

    it('pages and counts the open questions with the same filters, for the Dạy bot card', async () => {
        gapRepository.findOpenByWorkspace.mockResolvedValue([]);
        gapRepository.countOpenByWorkspace.mockResolvedValue(0);
        const find = { askedConversationIds: { $contains: ['conv-1'] } };
        const options = { paging: { limit: 5, offset: 0 } };

        await service.listOpen('ws-1', find, options);

        expect(gapRepository.findOpenByWorkspace).toHaveBeenCalledWith(
            'ws-1',
            find,
            options
        );
        expect(gapRepository.countOpenByWorkspace).toHaveBeenCalledWith(
            'ws-1',
            find
        );
    });

    it("creates the agent's FAQ item on the first answer, links and processes it", async () => {
        await service.answer(
            'ws-1',
            'gap-1',
            ' Có ạ, 3 đến 5 ngày. ',
            'user-1'
        );

        expect(knowledgeItemService.create).toHaveBeenCalledWith(
            {
                knowledgeBase: 'kb-1',
                workspace: 'ws-1',
                type: ENUM_KNOWLEDGE_BASE_ITEM_TYPE.TEXT,
                title: 'Câu hỏi thường gặp',
                content: 'Shop có giao ra Phú Quốc không?\nCó ạ, 3 đến 5 ngày.',
                metadata: { faq: true },
            },
            { actionBy: 'user-1' }
        );
        // The item is the agent's, so its title is in the agent's language.
        expect(messageService.setMessage).toHaveBeenCalledWith(
            'knowledgeGap.faqTitle',
            { customLanguage: 'vi' }
        );
        expect(chatbotKnowledgeItemService.linkItem).toHaveBeenCalledWith(
            'bot-1',
            'item-new',
            { actionBy: 'user-1' }
        );
        expect(knowledgeItemService.update).toHaveBeenCalledWith(
            'item-new',
            { status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY },
            { actionBy: 'user-1' }
        );
        expect(gapRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'gap-1', status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN },
            { status: ENUM_KNOWLEDGE_GAP_STATUS.ADDED },
            { actionBy: 'user-1' }
        );
    });

    it('adds the next answer to the locked FAQ item as its own paragraph', async () => {
        linkRepository.findFaqItem.mockResolvedValue({ id: 'faq-1' });
        // The row as read under the lock, not the copy found before it.
        lockedItem.content = 'Có xuất VAT không?\nCó.';

        await service.answer(
            'ws-1',
            'gap-1',
            'Có ạ.\n\n\nPhí ship 35.000đ.',
            'user-1'
        );

        expect(knowledgeItemService.create).not.toHaveBeenCalled();
        expect(knowledgeItemRepository.withLock).toHaveBeenCalledWith(
            'faq-1',
            expect.any(Function)
        );
        // Blank lines inside an answer would split it from its question.
        expect(knowledgeItemService.update).toHaveBeenNthCalledWith(
            1,
            'faq-1',
            {
                content:
                    'Có xuất VAT không?\nCó.\n\nShop có giao ra Phú Quốc không?\nCó ạ.\nPhí ship 35.000đ.',
            },
            { actionBy: 'user-1', em: txEm }
        );
        expect(gapRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'gap-1', status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN },
            { status: ENUM_KNOWLEDGE_GAP_STATUS.ADDED },
            { actionBy: 'user-1', em: txEm }
        );
        // Processed only after the commit, so the ingest reads the new text.
        expect(knowledgeItemService.update).toHaveBeenNthCalledWith(
            2,
            'faq-1',
            { status: ENUM_KNOWLEDGE_BASE_ITEM_STATUS.READY },
            { actionBy: 'user-1' }
        );
    });

    it('does not add the same pair twice when an answer is retried', async () => {
        const saved =
            'Có xuất VAT không?\nCó.\n\nShop có giao ra Phú Quốc không?\nCó ạ.';
        linkRepository.findFaqItem.mockResolvedValue({ id: 'faq-1' });
        lockedItem.content = saved;

        await service.answer('ws-1', 'gap-1', 'Có ạ.', 'user-1');

        expect(knowledgeItemService.update).toHaveBeenNthCalledWith(
            1,
            'faq-1',
            { content: saved },
            { actionBy: 'user-1', em: txEm }
        );
    });

    it('fails, saving nothing, when another request handled the question first', async () => {
        linkRepository.findFaqItem.mockResolvedValue({ id: 'faq-1' });
        gapRepository.updateRaw.mockResolvedValue(0);

        await expect(
            service.answer('ws-1', 'gap-1', 'Có ạ.', 'user-1')
        ).rejects.toBeInstanceOf(NotFoundException);
        // Thrown inside the lock, so the transaction rolls back.
        expect(knowledgeItemService.update).not.toHaveBeenCalled();
    });

    it('refuses a question that is not open in this workspace', async () => {
        gapRepository.findOpenInWorkspace.mockResolvedValue(null);

        await expect(
            service.answer('ws-1', 'gap-x', 'a', 'user-1')
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
            service.dismiss('ws-1', 'gap-x', 'user-1')
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(gapRepository.updateRaw).not.toHaveBeenCalled();
    });

    it('dismisses a question for good', async () => {
        await service.dismiss('ws-1', 'gap-1', 'user-1');

        expect(gapRepository.updateRaw).toHaveBeenCalledWith(
            { id: 'gap-1', status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN },
            { status: ENUM_KNOWLEDGE_GAP_STATUS.DISMISSED },
            { actionBy: 'user-1' }
        );
    });
});
