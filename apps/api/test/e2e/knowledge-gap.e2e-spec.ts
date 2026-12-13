import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { ChatbotEntity } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '@app/modules/knowledge-base/enums/knowledge-gap-status.enum';
import { KnowledgeGapEntity } from '@app/modules/knowledge-base/repository/entities/knowledge-gap.entity';
import { KnowledgeGapRepository } from '@app/modules/knowledge-base/repository/repositories/knowledge-gap.repository';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { bootstrapE2E, E2EContext } from './utils/app.setup';
import { login, SEED_USERS } from './utils/auth.helper';
import { createWorkspace } from './utils/workspace.helper';

// "Thiếu kiến thức" counts conversations, not classifier runs. The classifier
// reruns on a conversation at every new message and after an outage
// (rerunSince), in any order, so the count must hold against the real SQL.
// Requires Postgres + Redis up and the DB seeded (migrate:up && migrate:seed:e2e).
describe('E2E — knowledge gaps count each conversation once', () => {
    let ctx: E2EContext;
    let repository: KnowledgeGapRepository;
    let workspaceId: string;
    let chatbotId: string;

    const ask = (conversationId: string, question: string) =>
        repository.recordAsked({
            workspaceId,
            chatbotId,
            conversationId,
            question,
        });

    const rows = (question: string) =>
        ctx.app.get(EntityManager).fork().find(KnowledgeGapEntity, {
            chatbot: chatbotId,
            question,
        });

    beforeAll(async () => {
        ctx = await bootstrapE2E();
        const token = await login(ctx.app, ctx.base, SEED_USERS.individual);
        workspaceId = await createWorkspace(
            ctx.app,
            ctx.base,
            token,
            `gaps-${Date.now()}`
        );
        repository = ctx.app.get(KnowledgeGapRepository);

        const em = ctx.app.get(EntityManager).fork();
        const chatbot = em.create(ChatbotEntity, {
            workspace: em.getReference(WorkspaceEntity, workspaceId),
            name: 'Lumi',
            primaryLanguage: 'vi',
            modelProvider: 'deepseek',
            modelTextName: 'deepseek-chat',
        } as Partial<ChatbotEntity> as ChatbotEntity);
        await em.persistAndFlush(chatbot);
        chatbotId = chatbot.id;
    });

    afterAll(async () => {
        await ctx?.close();
    });

    it('counts A, B, then A again as two conversations', async () => {
        const [a, b] = [randomUUID(), randomUUID()];
        const question = 'Shop có giao ra Phú Quốc không?';

        await ask(a, question);
        await ask(a, question);
        await ask(b, ` ${question.toUpperCase()} `);
        await ask(a, question);

        const [gap] = await rows(question);
        expect(gap.askCount).toBe(2);
        expect([...gap.askedConversationIds].sort()).toEqual([a, b].sort());
    });

    it('leaves an answered question as the owner left it', async () => {
        const question = 'Có xuất hóa đơn VAT không?';
        await ask(randomUUID(), question);
        const [gap] = await rows(question);
        await repository.updateRaw(
            { id: gap.id },
            { status: ENUM_KNOWLEDGE_GAP_STATUS.ADDED }
        );

        await ask(randomUUID(), question);

        const [after] = await rows(question);
        expect(after.status).toBe(ENUM_KNOWLEDGE_GAP_STATUS.ADDED);
        expect(after.askCount).toBe(1);
    });

    it('opens a new row when the old one was soft-deleted', async () => {
        const question = 'Cửa hàng mở cửa mấy giờ?';
        await ask(randomUUID(), question);
        const [gap] = await rows(question);
        await repository.updateRaw(
            { id: gap.id },
            { deleted: true, deletedAt: new Date() }
        );

        await ask(randomUUID(), question);

        const live = (await rows(question)).filter(row => !row.deletedAt);
        expect(live).toHaveLength(1);
        expect(live[0].id).not.toBe(gap.id);
        expect(live[0].status).toBe(ENUM_KNOWLEDGE_GAP_STATUS.OPEN);
    });
});
