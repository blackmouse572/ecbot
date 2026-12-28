import { OnboardedEmailService } from '@app/modules/workspace/services/onboarded-email.service';
import { ENUM_SEND_EMAIL_PROCESS } from '@app/modules/email/enums/email.enum';

describe('OnboardedEmailService.send', () => {
    const enqueue = jest.fn();
    const getTotal = jest.fn();
    const cls = { get: jest.fn() };
    const service = new OnboardedEmailService(
        { getTotal } as any,
        { enqueue } as any,
        cls as any
    );
    const owner = { id: 'user-1', email: 'lan@b.com', name: 'Lan' } as any;
    const workspace = {
        id: 'ws-1',
        name: 'Spa Hoa Xinh',
        slug: 'spa-hoa-xinh',
    } as any;

    beforeEach(() => {
        jest.clearAllMocks();
        enqueue.mockResolvedValue(undefined);
        getTotal.mockResolvedValue(1);
        cls.get.mockReturnValue({ __language: 'vi' });
    });

    it('welcomes the owner of a first workspace, once, in the language of the request', async () => {
        await service.send(owner, workspace);

        // Deleted workspaces count: deleting the first and making another
        // is not a new sign-up.
        expect(getTotal).toHaveBeenCalledWith({ owner: 'user-1' });
        expect(enqueue).toHaveBeenCalledWith(
            'email',
            ENUM_SEND_EMAIL_PROCESS.ONBOARDED,
            {
                send: { email: 'lan@b.com', name: 'Lan' },
                data: {
                    workspaceName: 'Spa Hoa Xinh',
                    dashboardUrl: '/spa-hoa-xinh/dashboard',
                    language: 'vi',
                },
            },
            // A fixed name also stops a double submit within the hour.
            { taskName: 'ONBOARDED-user-1' }
        );
    });

    it('does not welcome someone who owns or owned another workspace', async () => {
        getTotal.mockResolvedValue(2);

        await service.send(owner, workspace);

        expect(enqueue).not.toHaveBeenCalled();
    });

    it('never throws: a failed email must not fail the sign-up', async () => {
        enqueue.mockRejectedValue(new Error('queue down'));

        await expect(service.send(owner, workspace)).resolves.toBeUndefined();
    });
});
