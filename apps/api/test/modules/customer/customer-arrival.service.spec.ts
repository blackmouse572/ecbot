import { readFileSync } from 'fs';
import { join } from 'path';
import { CustomerArrivalRepository } from '@app/modules/customer/repository/repositories/customer-arrival.repository';
import { knex, Knex } from '@mikro-orm/postgresql';
import { parse } from 'dotenv';
import { checkLocalDatabase } from '../../../scripts/guard-local-database';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import { CustomerArrivalService } from '@app/modules/customer/services/customer-arrival.service';

describe('CustomerArrivalService', () => {
    const repository = {
        exists: jest.fn(),
        create: jest.fn(async (data: object) => ({ id: 'arrival-1', ...data })),
        find: jest.fn(),
        postText: jest.fn(),
        findByCustomer: jest.fn(),
        report: jest.fn(),
        kindTotals: jest.fn(),
        customerIds: jest.fn((_ws: string, filter: object) => filter),
    };
    const service = new CustomerArrivalService(repository as any);
    const base = {
        workspaceId: 'ws-1',
        conversationId: 'conv-1',
        accountId: 'acc-1',
        messageId: 'msg-1',
        conversationCreatedAt: new Date(),
    };
    const ad = {
        kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
        key: '6045',
        label: 'Hộp quà Tết 2027',
        detail: { adId: '6045' },
    };

    beforeEach(() => {
        jest.clearAllMocks();
        repository.exists.mockResolvedValue(false);
    });

    it('records the signal the message carried', async () => {
        await service.record({ ...base, signal: ad });
        expect(repository.create).toHaveBeenCalledWith({
            workspace: 'ws-1',
            conversation: 'conv-1',
            account: 'acc-1',
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
            key: '6045',
            label: 'Hộp quà Tết 2027',
            detail: { adId: '6045' },
            messageId: 'msg-1',
        });
    });

    it('records the same source in the same chat once a day', async () => {
        repository.exists.mockResolvedValue(true);
        expect(await service.record({ ...base, signal: ad })).toBeNull();
        expect(repository.exists).toHaveBeenCalledWith(
            expect.objectContaining({
                conversation: 'conv-1',
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
                key: '6045',
            })
        );
        expect(repository.create).not.toHaveBeenCalled();
    });

    it('records a new chat with no signal as Nhắn thẳng into its channel', async () => {
        await service.record(base);
        expect(repository.create).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.DIRECT,
                key: 'acc-1',
                label: null,
            })
        );
    });

    it("records a new chat with no signal as the caller's fallback", async () => {
        await service.record({
            ...base,
            fallback: {
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
                key: 'direct:acc-1',
            },
        });
        expect(repository.create).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
                key: 'direct:acc-1',
            })
        );
    });

    it('leaves an old chat with no signal alone: nobody knows how it started', async () => {
        await service.record({
            ...base,
            conversationCreatedAt: new Date(Date.now() - 60 * 60 * 1000),
        });
        expect(repository.create).not.toHaveBeenCalled();
    });

    it('labels a post reply with the Bài đăng post it sits under', async () => {
        repository.postText.mockResolvedValue({
            text: 'Bánh Tết về rồi',
            permalink: 'https://threads.net/p/1',
        });
        await service.record({
            ...base,
            signal: {
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.POST,
                key: 'post-1',
                detail: { postId: 'post-1' },
            },
        });
        expect(repository.postText).toHaveBeenCalledWith('ws-1', 'post-1');
        expect(repository.create).toHaveBeenCalledWith(
            expect.objectContaining({
                label: 'Bánh Tết về rồi',
                detail: { postId: 'post-1', url: 'https://threads.net/p/1' },
            })
        );
    });

    it('never throws: a failure must not cost the customer a reply', async () => {
        repository.exists.mockRejectedValue(new Error('db down'));
        await expect(
            service.record({ ...base, signal: ad })
        ).resolves.toBeNull();
    });

    it('tells the bot about the newest arrival with a signal', async () => {
        repository.find.mockResolvedValue([ad]);
        expect(await service.botNote('conv-1')).toBe(
            '[The customer opened this chat from your ad "Hộp quà Tết 2027"]'
        );
        repository.find.mockResolvedValue([]);
        expect(await service.botNote('conv-1')).toBe('');
    });

    it("lists a customer's arrivals for the customer page", async () => {
        repository.findByCustomer.mockResolvedValue([
            {
                ...ad,
                id: 'arrival-1',
                conversation: { id: 'conv-1' },
                account: { id: 'acc-1' },
                messageId: null,
                createdAt: new Date('2026-12-24T01:00:00Z'),
            },
        ]);
        const [row] = await service.listForCustomer('ws-1', 'cust-1');
        expect(repository.findByCustomer).toHaveBeenCalledWith(
            'ws-1',
            'cust-1',
            50
        );
        expect(row).toMatchObject({
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
            label: 'Hộp quà Tết 2027',
            conversationId: 'conv-1',
            accountId: 'acc-1',
        });
    });

    it('narrows the customers list by Đến từ and Đến qua separately', () => {
        const source = { kind: 'AD', key: '6045' };

        // Each filter is its own arrival: a customer with a Website arrival
        // and an AD:6045 arrival matches both.
        expect(
            service.customerListFilter('ws-1', {
                kinds: ['WEBSITE'] as any,
                source: source as any,
            })
        ).toEqual({
            $and: [
                { id: { $in: { kinds: ['WEBSITE'] } } },
                { id: { $in: { source } } },
            ],
        });
        expect(service.customerListFilter('ws-1', {})).toEqual({});
    });

    it('reports the range the shop picked, by kind and by source', async () => {
        repository.kindTotals.mockResolvedValue([
            {
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
                newCustomers: 3,
                previousNewCustomers: 1,
            },
        ]);
        repository.report.mockResolvedValue([]);
        const report = await service.report('ws-1', 30);
        const [, from, to] = repository.report.mock.calls[0];
        expect(to.getTime() - from.getTime()).toBe(30 * 24 * 60 * 60 * 1000);
        expect(report.kinds[0]).toMatchObject({ newCustomers: 3 });
        expect(report.rows).toEqual([]);
    });
});

/**
 * The report's SQL, run on a real Postgres: a throwaway database on the
 * server DATABASE_URL names (local only), with just the columns the queries
 * read, dropped afterwards. CI's Postgres service always runs it; elsewhere
 * it is skipped when no local server answers.
 */
describe('CustomerArrivalRepository report SQL', () => {
    const WS = '00000000-0000-0000-0000-00000000000a';
    const OTHER_WS = '00000000-0000-0000-0000-00000000000b';
    const id = (n: number) =>
        `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
    const at = (day: string) => new Date(`2026-${day}T10:00:00Z`);
    const name = `arrival_report_spec_${process.pid}_${Date.now()}`;
    let admin: Knex | undefined;
    let db: Knex | undefined;
    let repo: CustomerArrivalRepository;

    beforeAll(async () => {
        const url = process.env.DATABASE_URL ?? apiEnv().DATABASE_URL;
        if (checkLocalDatabase({ DATABASE_URL: url }) !== null) return;
        const server = new URL(url!);
        server.pathname = '/postgres';
        admin = knex({ client: 'pg', connection: server.toString() });
        try {
            await admin.raw(`CREATE DATABASE "${name}"`);
        } catch (err) {
            await admin.destroy();
            admin = undefined;
            if (process.env.CI) throw err;
            return;
        }
        server.pathname = `/${name}`;
        db = knex({ client: 'pg', connection: server.toString() });
        await db.raw(SCHEMA);
        await seed(db);
        repo = new CustomerArrivalRepository({
            getKnex: () => db,
            getConnection: () => ({
                execute: async (sql: string, params: unknown[]) =>
                    (await db!.raw(sql, params as any[])).rows,
            }),
        } as any);
    }, 30000);

    afterAll(async () => {
        await db?.destroy();
        await admin?.raw(`DROP DATABASE IF EXISTS "${name}"`);
        await admin?.destroy();
    });

    async function seed(k: Knex): Promise<void> {
        // B is the customer now; A was merged into B, but one of A's
        // chats still points at A's contact point. C buys once.
        await k('customers').insert([
            {
                id: id(1),
                merged_into_customer_id: id(2),
                deleted_at: at('12-02'),
            },
            { id: id(2) },
            { id: id(3) },
        ]);
        await k('contact_points').insert([
            { id: id(11), customer_id: id(1) },
            { id: id(12), customer_id: id(2) },
            { id: id(13), customer_id: id(3) },
        ]);
        await k('conversations').insert([
            { id: id(21), contact_point_id: id(11) },
            { id: id(22), contact_point_id: id(12) },
            { id: id(23), contact_point_id: id(13) },
            { id: id(24), contact_point_id: null },
        ]);
        const arrival = (
            n: number,
            conversation: number,
            kind: string,
            key: string,
            day: string,
            workspace = WS
        ) => ({
            id: id(n),
            workspace_id: workspace,
            conversation_id: id(conversation),
            account_id: id(41),
            kind,
            key,
            created_at: at(day),
        });
        await k('accounts').insert([{ id: id(41), type: 'MESSENGER' }]);
        await k('customer_arrivals').insert([
            arrival(31, 21, 'AD', 'ad:1', '12-05'),
            arrival(32, 22, 'DIRECT', 'direct', '12-10'),
            arrival(33, 23, 'WEBSITE', 'shop.vn/', '11-20'),
            arrival(34, 24, 'WEBSITE', 'shop.vn/', '12-20', OTHER_WS),
        ]);
        const order = (
            n: string,
            customer: number,
            day: string,
            status = 'CONFIRMED'
        ) => ({
            id: n,
            workspace_id: WS,
            customer_id: id(customer),
            status,
            ordered_at: at(day),
        });
        await k('orders').insert([
            // After B's DIRECT arrival: last touch is DIRECT, not AD.
            order('o1', 2, '12-12'),
            order('o2', 2, '12-15', 'CANCELLED'),
            // Within the range, crediting C's arrival from before it.
            order('o3', 3, '12-03'),
        ]);
    }

    it('credits merged customers and the last arrival before each order', async () => {
        if (!db) return;

        const rows = await repo.report(WS, at('12-01'), at('12-31'));

        expect(
            rows.map(r => [
                r.kind,
                r.conversations,
                r.newCustomers,
                r.purchased,
            ])
        ).toEqual([
            // B's first arrival ever came through A's chat.
            ['AD', 1, 1, 0],
            ['DIRECT', 1, 0, 1],
            // No chat in the range, but an order in it.
            ['WEBSITE', 0, 0, 1],
        ]);
        const ad = rows[0];
        expect(ad.platforms).toEqual(['MESSENGER']);
        // 30 days from 1 Dec; the new customer came on day 4.
        expect(ad.trend).toHaveLength(30);
        expect(ad.trend[4]).toBe(1);
        expect(ad.trend.reduce((sum, n) => sum + n, 0)).toBe(1);
    });

    it('lists the customers who arrived through a kind or one source', async () => {
        if (!db) return;

        const ids = async (filter: object) =>
            (await repo.customerIds(WS, filter)).map(
                (r: Record<string, string>) => Object.values(r)[0]
            );

        // A's ad chat counts for B, the customer A went into.
        expect(await ids({ kinds: ['AD'] })).toEqual([id(2)]);
        expect((await ids({ kinds: ['AD', 'WEBSITE'] })).sort()).toEqual([
            id(2),
            id(3),
        ]);
        expect(
            await ids({ source: { kind: 'WEBSITE', key: 'shop.vn/' } })
        ).toEqual([id(3)]);
    });

    it('counts new customers per kind against the range before', async () => {
        if (!db) return;

        const totals = await repo.kindTotals(WS, at('12-01'), at('12-31'));

        expect(
            Object.fromEntries(
                totals.map(t => [
                    t.kind,
                    [t.newCustomers, t.previousNewCustomers],
                ])
            )
        ).toEqual({ AD: [1, 0], WEBSITE: [0, 1] });
    });
});

const SCHEMA = `
    CREATE TABLE customers (id uuid PRIMARY KEY,
        merged_into_customer_id uuid, deleted_at timestamptz);
    CREATE TABLE contact_points (id uuid PRIMARY KEY, customer_id uuid);
    CREATE TABLE conversations (id uuid PRIMARY KEY, contact_point_id uuid,
        deleted_at timestamptz);
    CREATE TABLE accounts (id uuid PRIMARY KEY, type text);
    CREATE TABLE customer_arrivals (id uuid PRIMARY KEY, workspace_id uuid,
        conversation_id uuid, account_id uuid, kind text, key text, label text, detail jsonb,
        created_at timestamptz, deleted_at timestamptz);
    CREATE TABLE orders (id varchar(20) PRIMARY KEY, workspace_id uuid,
        customer_id uuid, status text, ordered_at timestamptz,
        deleted_at timestamptz);
`;

/** apps/api/.env, which CI writes from .env.example. */
function apiEnv(): Record<string, string> {
    try {
        return parse(readFileSync(join(__dirname, '../../../.env')));
    } catch {
        return {};
    }
}
