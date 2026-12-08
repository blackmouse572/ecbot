import { ENUM_MESSAGE_DIRECTION } from '../../../src/modules/conversation/enums/message.enum';
import { ConversationRepository } from '../../../src/modules/conversation/repository/repositories/conversation.repository';

describe('ConversationRepository.advanceCustomerReceipt', () => {
    const buildRepo = (execute: jest.Mock) => {
        const em = { getConnection: () => ({ execute }) } as any;
        return new ConversationRepository(em);
    };
    const at = new Date('2026-12-08T10:00:00Z');

    it('binds kind, time, conversation, direction, ids, conversation in order', async () => {
        const execute = jest.fn().mockResolvedValue([]);

        await buildRepo(execute).advanceCustomerReceipt('c1', 'read', at, [
            'm1',
            'm2',
        ]);

        expect(execute.mock.calls[0][1]).toEqual([
            true,
            at,
            'c1',
            ENUM_MESSAGE_DIRECTION.OUTBOUND,
            ['m1', 'm2'],
            'c1',
            true,
        ]);
        expect(execute.mock.calls[0][0]).toContain('m.external_id IN (?)');
    });

    it('matches no message when the receipt names none', async () => {
        const execute = jest.fn().mockResolvedValue([]);

        await buildRepo(execute).advanceCustomerReceipt(
            'c1',
            'delivery',
            at,
            []
        );

        const [sql, params] = execute.mock.calls[0];
        expect(sql).toContain('AND false');
        expect(sql).not.toContain('IN (?)');
        expect(params).toEqual([
            false,
            at,
            'c1',
            ENUM_MESSAGE_DIRECTION.OUTBOUND,
            'c1',
            false,
        ]);
    });

    it('binds a null time when only ids are known', async () => {
        const execute = jest.fn().mockResolvedValue([]);

        await buildRepo(execute).advanceCustomerReceipt(
            'c1',
            'delivery',
            undefined,
            ['wamid.1']
        );

        expect(execute.mock.calls[0][1][1]).toBeNull();
    });

    it('only moves forward, caps at now, and skips an unknown time', async () => {
        const execute = jest.fn().mockResolvedValue([]);

        await buildRepo(execute).advanceCustomerReceipt('c1', 'read', at);

        const sql = execute.mock.calls[0][0] as string;
        expect(sql).toContain(
            'customer_delivered_at = GREATEST(c.customer_delivered_at, x.at)'
        );
        expect(sql).toContain('GREATEST(c.customer_read_at, x.at)');
        expect(sql).toContain('LEAST(now(), t.at)');
        expect(sql).toContain('WHERE t.at IS NOT NULL');
        expect(sql).toContain('m.direction = ?');
        expect(sql).toContain(
            'c.customer_delivered_at IS DISTINCT FROM GREATEST(c.customer_delivered_at, x.at)'
        );
    });
});
