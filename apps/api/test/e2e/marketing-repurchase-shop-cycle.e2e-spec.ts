import { EntityManager } from '@mikro-orm/postgresql';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ContactPointEntity } from '@app/modules/customer/repository/entities/contact-point.entity';
import { CustomerEntity } from '@app/modules/customer/repository/entities/customer.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { conversations } from './utils/conversation.helper';
import { http } from './utils/http';
import { bootstrapE2E, E2EContext } from './utils/app.setup';
import { login, SEED_USERS } from './utils/auth.helper';
import { createWorkspace, wsBase } from './utils/workspace.helper';

// Mua lại for purchases with no product group (a booking the classifier
// found, a staff tap): the shop's own cycle, 30 days until the shop has 5
// repurchases, then the median gap between them. Runs the Việc nên làm SQL
// against real Postgres. Requires Postgres + Redis up and the DB seeded
// (migration:up && migrate:seed:e2e).
describe('E2E — Mua lại with the shop cycle', () => {
    let ctx: E2EContext;
    let ownerToken: string;

    const day = 86_400_000;
    const ago = (days: number) => new Date(Date.now() - days * day);
    const auth = (t: string): [string, string] => [
        'Authorization',
        `Bearer ${t}`,
    ];

    /**
     * A workspace and its customers' purchases (days ago). Purchases have no
     * product group, unless `groupDays` gives every one a group with that
     * cycle.
     */
    const shop = async (
        purchases: Record<string, number[]>,
        groupDays?: number | null
    ) => {
        const workspaceId = await createWorkspace(
            ctx.app,
            ctx.base,
            ownerToken,
            `cycle-${Date.now()}`
        );
        const url = `${wsBase(ctx.base)}/${workspaceId}`;
        const em = ctx.app.get(EntityManager).fork();
        const workspace = em.getReference(WorkspaceEntity, workspaceId);
        const suffix = Date.now().toString(36);
        const talk = conversations(em, workspace, suffix);
        const customers = Object.keys(purchases).map(name => {
            const c = em.create(CustomerEntity, {
                workspace,
                name,
            } as Partial<CustomerEntity> as CustomerEntity);
            talk(
                em.create(ContactPointEntity, {
                    workspace,
                    customer: c,
                    platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    externalSenderId: `${name}-${suffix}`,
                })
            );
            return c;
        });
        await em.flush();

        let productGroupId: string | undefined;
        if (groupDays !== undefined) {
            const group = await http(ctx.app)
                .post(`${url}/product-groups`)
                .set(...auth(ownerToken))
                .send({
                    name: `Serum ${suffix}`,
                    ...(groupDays !== null && {
                        defaultRepurchaseDays: groupDays,
                    }),
                });
            expect(group.status).toBe(201);
            productGroupId = group.body.data.id;
        }

        for (const c of customers) {
            for (const daysAgo of purchases[c.name!]) {
                // Stay under the API's 10 requests per 0.5 s throttle.
                await new Promise(resolve => setTimeout(resolve, 60));
                const order = await http(ctx.app)
                    .post(`${url}/orders`)
                    .set(...auth(ownerToken))
                    .send({
                        customerId: c.id,
                        orderedAt: ago(daysAgo).toISOString(),
                        items: [
                            {
                                name: 'Đặt bàn 2 người',
                                quantity: 1,
                                ...(productGroupId && { productGroupId }),
                            },
                        ],
                    });
                expect(order.status).toBe(201);
            }
        }

        const res = await http(ctx.app)
            .get(`${url}/marketing/overview`)
            .set(...auth(ownerToken));
        expect(res.status).toBe(200);
        return res.body.data.todos.find((t: any) => t.key === 'REPURCHASE')
            .count;
    };

    beforeAll(async () => {
        ctx = await bootstrapE2E();
        ownerToken = await login(ctx.app, ctx.base, SEED_USERS.individual);
    });

    afterAll(async () => {
        await ctx?.close();
    });

    it('reminds 30-day-cycle customers when the shop has few repurchases', async () => {
        // An is at 26 of 30 days; Binh only at 10.
        expect(await shop({ An: [26], Binh: [10] })).toBe(1);
    });

    it('switches to the median gap once the shop has 5 repurchases', async () => {
        // Five customers came back after 10 days (long ago, so they are past
        // due themselves): the shop cycle is 10, and Chi, 9 days after her
        // only purchase, is due (on 30 days she would not be).
        expect(
            await shop({
                A: [60, 50],
                B: [61, 51],
                C: [62, 52],
                D: [63, 53],
                E: [64, 54],
                Chi: [9],
            })
        ).toBe(1);
    });

    it('keeps the product group cycle for grouped purchases', async () => {
        // 26 of 30 days would be due on the shop cycle, not on a 60-day group.
        expect(await shop({ An: [26] }, 60)).toBe(0);
    });

    it('leaves a group with no cycle out, as before', async () => {
        expect(await shop({ An: [26] }, null)).toBe(0);
    });
});
