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
