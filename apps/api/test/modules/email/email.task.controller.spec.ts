import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { EmailTaskController } from '../../../src/modules/email/controllers/email.task.controller';
import { EmailService } from '../../../src/modules/email/services/email.service';
import { ENUM_SEND_EMAIL_PROCESS } from '../../../src/modules/email/enums/email.enum';
import { AccountService } from '../../../src/modules/account/services/account.service';

describe('EmailTaskController.handle', () => {
    let controller: EmailTaskController;
    const sendWelcome = jest.fn();
    const sendOnboarded = jest.fn();
    const sendVerification = jest.fn();
    const sendPaymentFailed = jest.fn();
    const sendPlanRenewalReminder = jest.fn();
    const sendMarketingPostFailed = jest.fn();
    const hasChannelInUserWorkspaces = jest.fn();

    beforeEach(async () => {
        hasChannelInUserWorkspaces.mockReset().mockResolvedValue(false);
        sendWelcome.mockReset();
        sendOnboarded.mockReset();
        sendVerification.mockReset();
        sendPaymentFailed.mockReset();
        sendPlanRenewalReminder.mockReset();
        sendMarketingPostFailed.mockReset();
        const module: TestingModule = await Test.createTestingModule({
            controllers: [EmailTaskController],
            providers: [
                {
                    provide: EmailService,
                    useValue: {
                        sendWelcome,
                        sendOnboarded,
                        sendVerification,
                        sendPaymentFailed,
                        sendPlanRenewalReminder,
                        sendMarketingPostFailed,
                    },
                },
                {
                    provide: AccountService,
                    useValue: { hasChannelInUserWorkspaces },
                },
                // ApiKeyCloudTasksProtected's guard reads the Cloud Tasks key.
                { provide: ConfigService, useValue: { get: () => undefined } },
            ],
        }).compile();
        controller = module.get(EmailTaskController);
    });

    it('dispatches WELCOME to EmailService.sendWelcome with send + data', async () => {
        const res = await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.WELCOME,
            send: { email: 'a@b.com', name: 'A' },
            data: { language: 'vi' },
        });
        expect(sendWelcome).toHaveBeenCalledWith(
            { email: 'a@b.com', name: 'A' },
            { language: 'vi' }
        );
        expect(res).toEqual({});
    });

    it('sends the WELCOME nudge when the user has connected no channel yet', async () => {
        await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.WELCOME,
            send: { email: 'a@b.com', name: 'A' },
            data: { userId: 'user-1', language: 'vi' },
        });
        expect(hasChannelInUserWorkspaces).toHaveBeenCalledWith('user-1');
        expect(sendWelcome).toHaveBeenCalled();
    });

    it('skips the WELCOME nudge when the user already connected a channel', async () => {
        hasChannelInUserWorkspaces.mockResolvedValue(true);
        const res = await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.WELCOME,
            send: { email: 'a@b.com', name: 'A' },
            data: { userId: 'user-1', language: 'vi' },
        });
        expect(sendWelcome).not.toHaveBeenCalled();
        expect(res).toEqual({});
    });

    it('dispatches ONBOARDED to EmailService.sendOnboarded', async () => {
        const data = {
            workspaceName: 'Spa Hoa Xinh',
            dashboardUrl: '/spa-hoa-xinh/dashboard',
            language: 'vi',
        };
        await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.ONBOARDED,
            send: { email: 'a@b.com', name: 'A' },
            data,
        });
        expect(sendOnboarded).toHaveBeenCalledWith(
            { email: 'a@b.com', name: 'A' },
            data
        );
    });

    it('dispatches VERIFICATION to EmailService.sendVerification with send + data', async () => {
        const res = await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.VERIFICATION,
            send: { email: 'a@b.com', name: 'A' },
            data: { otp: '123456', expiredAt: new Date(0), reference: 'ref' },
        });
        expect(sendVerification).toHaveBeenCalledWith(
            { email: 'a@b.com', name: 'A' },
            { otp: '123456', expiredAt: new Date(0), reference: 'ref' }
        );
        expect(res).toEqual({});
    });

    it('dispatches PAYMENT_FAILED to EmailService.sendPaymentFailed', async () => {
        const data = {
            workspaceName: 'Kunmart',
            graceEndsAt: '2026-10-22T03:00:00.000Z',
            billingUrl: '/kunmart/dashboard',
            reminder: true,
        };
        await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.PAYMENT_FAILED,
            send: { email: 'a@b.com', name: 'A' },
            data,
        } as any);
        expect(sendPaymentFailed).toHaveBeenCalledWith(
            { email: 'a@b.com', name: 'A' },
            data
        );
    });

    it('dispatches PLAN_RENEWAL_REMINDER to EmailService.sendPlanRenewalReminder', async () => {
        const data = {
            workspaceName: 'Kunmart',
            planName: 'Growth',
            periodEnd: '2026-12-15T03:00:00.000Z',
            billingUrl: '/kunmart/settings/billing',
        };
        await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.PLAN_RENEWAL_REMINDER,
            send: { email: 'a@b.com', name: 'A' },
            data,
        } as any);
        expect(sendPlanRenewalReminder).toHaveBeenCalledWith(
            { email: 'a@b.com', name: 'A' },
            data
        );
    });

    it('dispatches MARKETING_POST_FAILED to EmailService.sendMarketingPostFailed', async () => {
        const data = {
            accounts: 'Lumi Threads',
            postText: 'Hộp quà Tết giảm 15%',
            postsUrl: '/lumi/marketing/posts?view=list&tab=FAILED',
        };
        await controller.handle({
            jobName: ENUM_SEND_EMAIL_PROCESS.MARKETING_POST_FAILED,
            send: { email: 'a@b.com', name: 'A' },
            data,
        } as any);
        expect(sendMarketingPostFailed).toHaveBeenCalledWith(
            { email: 'a@b.com', name: 'A' },
            data
        );
    });
});
