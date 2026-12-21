import en from '@app/languages/en/notification.json';
import vi from '@app/languages/vi/notification.json';
import { NotificationService } from '@app/modules/notification/services/notification.service';

describe('NotificationService.createOrderNotice', () => {
    const create = jest.fn(async (data: unknown) => data);
    const messageService = {
        setMessage: jest.fn(
            (
                key: string,
                options?: { properties?: Record<string, string | number> }
            ) =>
                options?.properties
                    ? `${key}(${Object.values(options.properties).join('|')})`
                    : key
        ),
    };
    const service = new NotificationService(
        { create } as any,
        {} as any,
        messageService as any,
        { sendToUser: async () => undefined } as any
    );
    const data = {
        orderId: 'o1',
        workspaceId: 'w1',
        workspaceSlug: 'lumi',
        kind: 'pending' as const,
        customerName: 'Ngô An',
        items: 3,
        total: 1630000,
        currency: 'VND',
        language: 'vi',
    };

    beforeEach(() => create.mockClear());

    it('names the customer, the items and the total, and links the order', async () => {
        await service.createOrderNotice('user-1', data);
        const notice = create.mock.calls[0][0] as any;
        expect(notice.title).toBe('notification.orderNotice.titlePending');
        expect(notice.message.replace(/\s/g, ' ')).toBe(
            'notification.orderNotice.message(Ngô An|3| · 1.630.000 ₫)'
        );
        expect(notice.recipient).toBe('user-1');
        expect(notice.metadata).toMatchObject({
            actionUrl: '/lumi/orders?order=o1',
            data: { kind: 'order', orderId: 'o1', workspaceId: 'w1' },
        });
    });

    it('leaves the total out when the order has no prices', async () => {
        await service.createOrderNotice('user-1', {
            ...data,
            kind: 'review',
            total: 0,
        });
        const notice = create.mock.calls[0][0] as any;
        expect(notice.title).toBe('notification.orderNotice.titleReview');
        expect(notice.message).toBe(
            'notification.orderNotice.message(Ngô An|3|)'
        );
    });

    it('has every string in both languages', () => {
        for (const strings of [en, vi]) {
            expect(Object.keys(strings.orderNotice).sort()).toEqual([
                'actionText',
                'message',
                'titleConfirmed',
                'titlePending',
                'titleReview',
            ]);
        }
    });
});
