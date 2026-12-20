import { MikroORM, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_ACTIVITY_ACTION } from '@app/modules/activity/enums/activity.enum';
import { ActivityEntity } from '@app/modules/activity/repository/entities/activity.entity';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { ConversationService } from '@app/modules/conversation/services/conversation.service';
import { ContactPointEntity } from '@app/modules/customer/repository/entities/contact-point.entity';
import { CustomerEntity } from '@app/modules/customer/repository/entities/customer.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { bootstrapE2E, E2EContext } from './utils/app.setup';
import { login, SEED_USERS } from './utils/auth.helper';
import { conversations } from './utils/conversation.helper';
import { http } from './utils/http';
import { createWorkspace, wsBase } from './utils/workspace.helper';

// The dashboard's handoff rate counts `conversation_handoff` activity rows.
// Requires Postgres + Redis up and the DB seeded (migrate:up && migrate:seed:e2e).
describe('E2E — conversation handoffs, takeovers and resolves are logged', () => {
    let ctx: E2EContext;
    let workspaceId: string;
    let token: string;

    beforeAll(async () => {
        ctx = await bootstrapE2E();
        token = await login(ctx.app, ctx.base, SEED_USERS.individual);
        workspaceId = await createWorkspace(
            ctx.app,
            ctx.base,
            token,
            `handoff-${Date.now()}`
        );
    });

    afterAll(async () => {
        await ctx?.close();
    });

    const newConversation = async (): Promise<ConversationEntity> => {
        const em = ctx.app.get(EntityManager).fork();
        const workspace = em.getReference(WorkspaceEntity, workspaceId);
        const suffix = `${Date.now().toString(36)}${Math.random()}`;
        const customer = em.create(CustomerEntity, {
            workspace,
            name: 'Lan',
        } as Partial<CustomerEntity> as CustomerEntity);
        const contactPoint = em.create(ContactPointEntity, {
            workspace,
            customer,
            platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            externalSenderId: `lan-${suffix}`,
        });
        const conversation = conversations(em, workspace, suffix)(contactPoint);
        await em.flush();
        return conversation;
    };

    const rowsOf = (action: ENUM_ACTIVITY_ACTION, conversationId: string) =>
        ctx.app
            .get(EntityManager)
            .fork()
            .find(ActivityEntity, {
                action,
                workspace: workspaceId,
                metadata: { id: conversationId },
            });

    it('writes one row for the first handoff of an episode', async () => {
        const conversation = await newConversation();
        const service = ctx.app.get(ConversationService);
        const orm = ctx.app.get(MikroORM);

        // As the reply worker runs it: one request context for the turn.
        await RequestContext.create(orm.em, async () => {
            await orm.em.findOneOrFail(WorkspaceEntity, { id: workspaceId });
            const loaded = await orm.em.findOneOrFail(
                ConversationEntity,
                { id: conversation.id },
                {
                    populate: [
                        'chatbot',
                        'chatbot.workspace',
                        'account',
                        'contactPoint.customer',
                    ] as any,
                }
            );
            await service.triggerHandoff(
                loaded,
                workspaceId,
                'keyword_trigger'
            );
        });

        const rows = await rowsOf(
            ENUM_ACTIVITY_ACTION.CONVERSATION_HANDOFF,
            conversation.id
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].metadata).toMatchObject({ reason: 'keyword_trigger' });
    });

    // The dashboard counts takeovers and resolves from these rows too.
    const patch = (conversationId: string, path: string, body: object) =>
        http(ctx.app)
            .patch(
                `${wsBase(ctx.base)}/${workspaceId}/conversations/${conversationId}/${path}`
            )
            .set('Authorization', `Bearer ${token}`)
            .send(body);

    it('logs a takeover and a hand-back when a member switches the bot', async () => {
        const { id } = await newConversation();

        expect((await patch(id, 'bot', { botEnabled: false })).status).toBe(
            200
        );
        expect((await patch(id, 'bot', { botEnabled: true })).status).toBe(200);

        expect(
            await rowsOf(ENUM_ACTIVITY_ACTION.CONVERSATION_TAKEOVER, id)
        ).toHaveLength(1);
        expect(
            await rowsOf(ENUM_ACTIVITY_ACTION.CONVERSATION_BOT_RESUMED, id)
        ).toHaveLength(1);
    });

    it('logs a resolve and a reopen when a member changes the status', async () => {
        const { id } = await newConversation();

        expect((await patch(id, 'status', { status: 'RESOLVED' })).status).toBe(
            200
        );
        expect((await patch(id, 'status', { status: 'OPEN' })).status).toBe(
            200
        );

        expect(
            await rowsOf(ENUM_ACTIVITY_ACTION.CONVERSATION_RESOLVED, id)
        ).toHaveLength(1);
        expect(
            await rowsOf(ENUM_ACTIVITY_ACTION.CONVERSATION_REOPENED, id)
        ).toHaveLength(1);
    });
});
