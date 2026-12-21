import { ENUM_ORDER_STATUS } from 'src/modules/order/enums/order.enum';
import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';
import { OrderNoticeService } from 'src/modules/order/services/order-notice.service';

describe('OrderNoticeService', () => {
    const notificationService = { createOrderNotice: jest.fn() };
    const workspaceMemberRepository = { findActiveByWorkspace: jest.fn() };
    const service = new OrderNoticeService(
        notificationService as any,
        workspaceMemberRepository as any
    );

    const member = (id: string, role: Record<string, any>) => ({
        user: { id },
        workspace: { slug: 'lumi' },
        role: { isActive: true, ...role },
    });
    const order = (extra: Record<string, any> = {}) =>
        ({
            id: 'o1',
            status: ENUM_ORDER_STATUS.PENDING,
            needsReview: false,
            total: 320000,
            currency: 'VND',
            customer: { name: 'Lan' },
            items: { getItems: () => [{}, {}] },
            ...extra,
        }) as any;

    beforeEach(() => {
        jest.clearAllMocks();
        notificationService.createOrderNotice.mockResolvedValue({});
        workspaceMemberRepository.findActiveByWorkspace.mockResolvedValue([
            member('owner', { type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER }),
            member('sales', {
                permissions: [{ subject: ENUM_POLICY_SUBJECT.ORDER }],
            }),
            member('support', {
                permissions: [{ subject: ENUM_POLICY_SUBJECT.CONVERSATION }],
            }),
        ]);
    });

    it('tells members who can see orders, and no one else', async () => {
        await service.botSaved('w1', order(), 'vi');
        const recipients = notificationService.createOrderNotice.mock.calls.map(
            call => call[0]
        );
        expect(recipients).toEqual(['owner', 'sales']);
        expect(notificationService.createOrderNotice.mock.calls[0][1]).toEqual({
            orderId: 'o1',
            workspaceId: 'w1',
            workspaceSlug: 'lumi',
            kind: 'pending',
            customerName: 'Lan',
            items: 2,
            total: 320000,
            currency: 'VND',
            language: 'vi',
        });
    });

    it.each([
        [{ status: ENUM_ORDER_STATUS.CONFIRMED }, 'confirmed'],
        [{ needsReview: true }, 'review'],
    ])('names the kind of order %o', async (extra, kind) => {
        await service.botSaved('w1', order(extra));
        expect(
            notificationService.createOrderNotice.mock.calls[0][1].kind
        ).toBe(kind);
    });

    it('never throws when a notification fails', async () => {
        notificationService.createOrderNotice.mockRejectedValue(
            new Error('down')
        );
        await expect(service.botSaved('w1', order())).resolves.toBeUndefined();
        workspaceMemberRepository.findActiveByWorkspace.mockRejectedValue(
            new Error('db')
        );
        await expect(service.botSaved('w1', order())).resolves.toBeUndefined();
    });
});
