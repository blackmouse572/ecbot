import { CustomerRepository } from '@app/modules/customer/repository/repositories/customer.repository';
import { EntityManager } from '@mikro-orm/postgresql';

// A merge keeps the losing row with mergedIntoCustomerId set; listing it would
// show the same person twice.
describe('CustomerRepository list', () => {
    let repo: CustomerRepository;

    beforeEach(() => {
        repo = new CustomerRepository({} as EntityManager);
    });

    it('lists the workspace customers that are not deleted or merged away', async () => {
        const find = jest.spyOn(repo as any, 'find').mockResolvedValue([]);

        await repo.findByWorkspace(
            'ws-1',
            { name: { $ilike: '%an%' } },
            { paging: { limit: 20, offset: 0 } }
        );

        expect(find).toHaveBeenCalledWith(
            {
                workspace: 'ws-1',
                deletedAt: null,
                mergedIntoCustomerId: null,
                name: { $ilike: '%an%' },
            },
            { paging: { limit: 20, offset: 0 } }
        );
    });

    it('counts with the same filter', async () => {
        const getTotal = jest
            .spyOn(repo, 'getTotal')
            .mockResolvedValue(7 as never);

        await expect(
            repo.countByWorkspace('ws-1', { phone: '0909' })
        ).resolves.toBe(7);

        expect(getTotal).toHaveBeenCalledWith({
            workspace: 'ws-1',
            deletedAt: null,
            mergedIntoCustomerId: null,
            phone: '0909',
        });
    });

    // "Lần nhắn cuối" lives on the customer's conversations, not on the row.
    it('orders by the last message in any of the customer conversations, newest first', async () => {
        const find = jest.spyOn(repo as any, 'find').mockResolvedValue([]);

        await repo.findByWorkspace(
            'ws-1',
            {},
            {
                paging: { limit: 20, offset: 0 },
                order: { lastMessageAt: 'DESC', id: 'DESC' } as any,
            }
        );

        const options = find.mock.calls[0][1] as any;
        expect(options.order).toBeUndefined();
        const entries = Object.entries(options.orderBy);
        expect(entries).toHaveLength(2);
        expect(entries[0][1]).toBe('desc nulls last');
        expect(entries[1]).toEqual(['id', 'DESC']);
    });

    it('keeps a plain column order as it is', async () => {
        const find = jest.spyOn(repo as any, 'find').mockResolvedValue([]);
        const options = { order: { name: 'ASC' } as any };

        await repo.findByWorkspace('ws-1', {}, options);

        expect(find.mock.calls[0][1]).toBe(options);
    });
});
