import { EntityManager } from '@mikro-orm/postgresql';
import { ActivityEntity } from '@app/modules/activity/repository/entities/activity.entity';
import { ChatbotEntity } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import { SkillEntity } from '@app/modules/skill/repository/entities/skill.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { bootstrapE2E, E2EContext } from './utils/app.setup';
import { login, SEED_USERS } from './utils/auth.helper';
import { http } from './utils/http';
import { createWorkspace, wsBase } from './utils/workspace.helper';

// Turning a skill on or off for an agent is logged with both names, and only
// for an agent of the caller's workspace.
// Requires Postgres + Redis up and the DB seeded (migration:up && migrate:seed:e2e).
describe('E2E — skills turned on and off for an agent', () => {
    let ctx: E2EContext;
    let token: string;
    let workspaceId: string;
    let otherWorkspaceId: string;
    let skillId: string;
    let chatbotId: string;
    let foreignChatbotId: string;

    const em = () => ctx.app.get(EntityManager).fork();

    const newChatbot = async (workspace: string): Promise<string> => {
        const fork = em();
        const chatbot = fork.create(ChatbotEntity, {
            workspace: fork.getReference(WorkspaceEntity, workspace),
            name: 'Mộc',
            primaryLanguage: 'vi',
            modelProvider: 'deepseek',
            modelTextName: 'deepseek-chat',
        } as Partial<ChatbotEntity> as ChatbotEntity);
        await fork.persistAndFlush(chatbot);
        return chatbot.id;
    };

    beforeAll(async () => {
        ctx = await bootstrapE2E();
        token = await login(ctx.app, ctx.base, SEED_USERS.individual);
        workspaceId = await createWorkspace(
            ctx.app,
            ctx.base,
            token,
            `skill-log-${Date.now()}`
        );
        otherWorkspaceId = await createWorkspace(
            ctx.app,
            ctx.base,
            token,
            `skill-log-other-${Date.now()}`
        );
        const fork = em();
        const skill = fork.create(SkillEntity, {
            workspace: fork.getReference(WorkspaceEntity, workspaceId),
            name: 'Đặt bàn',
            slug: 'dat-ban',
            s3: {
                bucket: 'b',
                key: 'k',
                completedUrl: 'http://localhost/k',
                mime: 'text/markdown',
                extension: 'md',
                size: 1,
            },
        } as any);
        await fork.persistAndFlush(skill);
        skillId = skill.id;
        chatbotId = await newChatbot(workspaceId);
        foreignChatbotId = await newChatbot(otherWorkspaceId);
    });

    afterAll(async () => {
        await ctx?.close();
    });

    const path = (bot: string) =>
        `${wsBase(ctx.base)}/${workspaceId}/chatbot/${bot}/skill/${skillId}`;
    const auth = (req: any) => req.set('Authorization', `Bearer ${token}`);

    it('logs both names on attach, toggle and detach', async () => {
        const client = () => http(ctx.app);
        await auth(client().post(path(chatbotId)))
            .send({})
            .expect(201);
        await auth(client().patch(path(chatbotId)))
            .send({ enabled: false })
            .expect(200);
        await auth(client().delete(path(chatbotId))).expect(200);

        const rows = await em().find(
            ActivityEntity,
            { workspace: workspaceId, subject: 'SKILL' as any },
            { orderBy: { createdAt: 'asc' } }
        );
        expect(rows.map(r => r.action)).toEqual([
            'chatbot_skill_enable',
            'chatbot_skill_disable',
            'chatbot_skill_disable',
        ]);
        for (const row of rows) {
            expect(row.metadata).toMatchObject({
                id: skillId,
                name: 'Đặt bàn',
                chatbotId,
                chatbotName: 'Mộc',
            });
        }
    });

    it("refuses another workspace's agent", async () => {
        await auth(http(ctx.app).post(path(foreignChatbotId)))
            .send({})
            .expect(404);
    });
});
