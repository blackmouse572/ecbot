import en from '@app/languages/en/notification.json';
import vi from '@app/languages/vi/notification.json';
import {
    NotificationPriority,
    NotificationType,
} from '@app/modules/notification/enums/notification.enum';
import { NotificationService } from '@app/modules/notification/services/notification.service';

describe('NotificationService subscription notifications', () => {
    // Echo the key so the assertions read which string was picked.
    const messageService = { setMessage: jest.fn((key: string) => key) };
    const service = new NotificationService(
        {} as any,
        {} as any,
        messageService as any,
        { sendToUser: async () => undefined } as any
    );
    const create = jest.spyOn(service, 'create').mockResolvedValue({} as any);

    beforeEach(() => {
        create.mockClear();
        messageService.setMessage.mockClear();
    });

    describe('createLowTokenBalance', () => {
        it('links to the workspace usage page, not a bare /usage', async () => {
            await service.createLowTokenBalance('user-1', 'ws-1', {
                workspaceName: 'Kunmart',
                workspaceSlug: 'kunmart',
                usedPercent: 36,
            });

            expect(create.mock.calls[0][0]).toMatchObject({
                recipient: 'user-1',
                workspace: 'ws-1',
                metadata: {
                    actionUrl: '/kunmart/usage',
                    data: { usedPercent: 36 },
                },
            });
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.lowTokenBalance.message',
                { properties: { workspaceName: 'Kunmart', usedPercent: 36 } }
            );
        });
    });

    describe('createTokenCredited', () => {
        it('links to the workspace usage page', async () => {
            await service.createTokenCredited('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                amount: 1000000,
            });

            expect(create.mock.calls[0][0]).toMatchObject({
                metadata: { actionUrl: '/acme/usage' },
            });
        });

        it('puts the note, as plain text, at the end of the message', async () => {
            await service.createTokenCredited('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                amount: 1000000,
                note: 'Bù **2 ngày** lỗi.\n\n- Không hết hạn\n- Xem [hướng dẫn](https://ecbot.dev/docs)',
            });

            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.tokenCredited.note',
                {
                    properties: {
                        note: 'Bù 2 ngày lỗi. Không hết hạn Xem hướng dẫn',
                    },
                }
            );
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.tokenCredited.message',
                {
                    properties: {
                        workspaceName: 'Acme',
                        amount: 1000000,
                        note: 'notification.tokenCredited.note',
                    },
                }
            );
        });

        it('keeps the rich note and marks the kind for the app dialog', async () => {
            const note = 'Bù **2 ngày** lỗi.';
            await service.createTokenCredited('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                amount: 1000000,
                note,
            });

            expect(create.mock.calls[0][0].metadata.data).toEqual({
                kind: 'TOKEN_CREDITED',
                amount: 1000000,
                note,
            });
        });

        it('keeps the plain message when there is no note', async () => {
            await service.createTokenCredited('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                amount: 1000000,
            });

            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.tokenCredited.message',
                {
                    properties: {
                        workspaceName: 'Acme',
                        amount: 1000000,
                        note: '',
                    },
                }
            );
        });

        it('treats a blank note as no note', async () => {
            await service.createTokenCredited('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                amount: 1000000,
                note: '   \n ',
            });

            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.tokenCredited.message',
                expect.objectContaining({
                    properties: expect.objectContaining({ note: '' }),
                })
            );
        });
    });

    describe('createSubscriptionPlanChanged', () => {
        it('notifies the owner of the new plan and links to usage', async () => {
            await service.createSubscriptionPlanChanged('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                fromPlan: 'free',
                toPlan: 'pro',
                note: 'Upgrade confirmed',
            });

            const dto = create.mock.calls[0][0];

            expect(dto).toMatchObject({
                title: 'notification.subscriptionPlanChanged.title',
                type: NotificationType.SUCCESS,
                priority: NotificationPriority.MEDIUM,
                recipient: 'user-1',
                workspace: 'ws-1',
                metadata: {
                    actionUrl: '/acme/usage',
                    actionText:
                        'notification.subscriptionPlanChanged.actionText',
                    data: {
                        fromPlan: 'free',
                        toPlan: 'pro',
                        note: 'Upgrade confirmed',
                    },
                },
            });
            // The message mock echoes the template key, so the {note} slot is
            // filled with the rendered note call's echo below.
            expect(dto.message).toBe(
                'notification.subscriptionPlanChanged.message'
            );
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionPlanChanged.note',
                { properties: { note: 'Upgrade confirmed' } }
            );
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionPlanChanged.message',
                {
                    properties: {
                        workspaceName: 'Acme',
                        fromPlan: 'free',
                        toPlan: 'pro',
                        note: 'notification.subscriptionPlanChanged.note',
                    },
                }
            );
        });

        it('keeps the plain message when there is no note', async () => {
            await service.createSubscriptionPlanChanged('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                fromPlan: 'free',
                toPlan: 'pro',
            });

            const dto = create.mock.calls[0][0];

            expect(dto.message).toBe(
                'notification.subscriptionPlanChanged.message'
            );
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionPlanChanged.message',
                {
                    properties: {
                        workspaceName: 'Acme',
                        fromPlan: 'free',
                        toPlan: 'pro',
                        note: '',
                    },
                }
            );
            expect(messageService.setMessage).not.toHaveBeenCalledWith(
                'notification.subscriptionPlanChanged.note',
                expect.anything()
            );
            expect(dto.metadata.data.note).toBeUndefined();
        });

        it('announces a scheduled change with the date instead of "now"', async () => {
            await service.createSubscriptionPlanChanged('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                fromPlan: 'free',
                toPlan: 'pro',
                scheduledOn: '2026-11-01',
                note: 'Downgrade confirmed',
            });

            const dto = create.mock.calls[0][0];

            expect(dto).toMatchObject({
                title: 'notification.subscriptionPlanChanged.scheduledTitle',
                type: NotificationType.SUCCESS,
                priority: NotificationPriority.MEDIUM,
                recipient: 'user-1',
                workspace: 'ws-1',
            });
            expect(dto.message).toBe(
                'notification.subscriptionPlanChanged.scheduledMessage'
            );
            // The scheduled template does not mention the old plan and never
            // renders "now", so it is not handed a fromPlan.
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionPlanChanged.scheduledMessage',
                {
                    properties: {
                        workspaceName: 'Acme',
                        toPlan: 'pro',
                        scheduledOn: '2026-11-01',
                        note: 'notification.subscriptionPlanChanged.note',
                    },
                }
            );
            expect(messageService.setMessage).not.toHaveBeenCalledWith(
                'notification.subscriptionPlanChanged.message',
                expect.anything()
            );
        });
    });

    describe('createSubscriptionCanceled', () => {
        it('tells the owner when the plan ends and links to usage', async () => {
            await service.createSubscriptionCanceled('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                planName: 'pro',
                periodEnd: '2026-11-01',
                reason: 'Payment failed',
            });

            const dto = create.mock.calls[0][0];

            expect(dto).toMatchObject({
                title: 'notification.subscriptionCanceled.title',
                type: NotificationType.SUCCESS,
                priority: NotificationPriority.MEDIUM,
                recipient: 'user-1',
                workspace: 'ws-1',
                metadata: {
                    actionUrl: '/acme/usage',
                    actionText: 'notification.subscriptionCanceled.actionText',
                    data: { planName: 'pro', reason: 'Payment failed' },
                },
            });
            // The message mock echoes the template key, so the {note} slot is
            // filled with the rendered note call's echo below.
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionCanceled.note',
                { properties: { note: 'Payment failed' } }
            );
            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionCanceled.message',
                {
                    properties: {
                        workspaceName: 'Acme',
                        planName: 'pro',
                        periodEnd: '2026-11-01',
                        note: 'notification.subscriptionCanceled.note',
                    },
                }
            );
            expect(dto.message).toBe(
                'notification.subscriptionCanceled.message'
            );
        });

        it('keeps the plain message when there is no reason', async () => {
            await service.createSubscriptionCanceled('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                planName: 'pro',
                periodEnd: '2026-11-01',
            });

            const dto = create.mock.calls[0][0];

            expect(messageService.setMessage).toHaveBeenCalledWith(
                'notification.subscriptionCanceled.message',
                {
                    properties: {
                        workspaceName: 'Acme',
                        planName: 'pro',
                        periodEnd: '2026-11-01',
                        note: '',
                    },
                }
            );
            expect(messageService.setMessage).not.toHaveBeenCalledWith(
                'notification.subscriptionCanceled.note',
                expect.anything()
            );
            expect(dto.message).toBe(
                'notification.subscriptionCanceled.message'
            );
            expect(dto.metadata.data.reason).toBeUndefined();
        });
    });

    describe('createSubscriptionResumed', () => {
        it('tells the owner the plan renews and links to usage', async () => {
            await service.createSubscriptionResumed('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                planName: 'pro',
            });

            expect(create.mock.calls[0][0]).toMatchObject({
                title: 'notification.subscriptionResumed.title',
                message: 'notification.subscriptionResumed.message',
                type: NotificationType.SUCCESS,
                priority: NotificationPriority.MEDIUM,
                recipient: 'user-1',
                workspace: 'ws-1',
                metadata: {
                    actionUrl: '/acme/usage',
                    actionText: 'notification.subscriptionResumed.actionText',
                    data: { planName: 'pro' },
                },
            });
        });
    });

    describe('createPlanRenewalReminder', () => {
        it('says when the paid period ends and links to billing', async () => {
            await service.createPlanRenewalReminder('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                planName: 'Growth',
                periodEnd: '15/12/2026',
            });

            expect(create.mock.calls[0][0]).toMatchObject({
                title: 'notification.planRenewalReminder.title',
                message: 'notification.planRenewalReminder.message',
                type: NotificationType.WARNING,
                recipient: 'user-1',
                workspace: 'ws-1',
                metadata: {
                    actionUrl: '/acme/settings/billing',
                    actionText: 'notification.planRenewalReminder.actionText',
                    data: { planName: 'Growth', periodEnd: '15/12/2026' },
                },
            });
        });
    });

    describe('createPlanExpired', () => {
        it('says the paid plan ended and links to billing', async () => {
            await service.createPlanExpired('user-1', 'ws-1', {
                workspaceName: 'Acme',
                workspaceSlug: 'acme',
                planName: 'Growth',
            });

            expect(create.mock.calls[0][0]).toMatchObject({
                title: 'notification.planExpired.title',
                message: 'notification.planExpired.message',
                type: NotificationType.WARNING,
                metadata: {
                    actionUrl: '/acme/settings/billing',
                    actionText: 'notification.planExpired.actionText',
                    data: { planName: 'Growth' },
                },
            });
        });
    });

    it.each([
        ['en', en],
        ['vi', vi],
    ])('has every subscription string in %s', (_lang, messages) => {
        const {
            subscriptionPlanChanged,
            subscriptionCanceled,
            subscriptionResumed,
            planRenewalReminder,
            planExpired,
        } = messages as any;

        for (const block of [
            subscriptionPlanChanged,
            subscriptionCanceled,
            subscriptionResumed,
            planRenewalReminder,
            planExpired,
        ]) {
            expect(block.title).toBeTruthy();
            expect(block.message).toContain('{workspaceName}');
            expect(block.actionText).toBeTruthy();
        }
        expect(subscriptionPlanChanged.message).toContain('{fromPlan}');
        expect(subscriptionPlanChanged.message).toContain('{toPlan}');
        // The narratives carry a {note} slot so editors place the note per
        // language; empty-string interpolation must leave a clean sentence.
        expect(subscriptionPlanChanged.message).toContain('{note}');
        expect(subscriptionPlanChanged.scheduledTitle).toBeTruthy();
        expect(subscriptionPlanChanged.scheduledMessage).toContain(
            '{workspaceName}'
        );
        expect(subscriptionPlanChanged.scheduledMessage).toContain('{toPlan}');
        expect(subscriptionPlanChanged.scheduledMessage).toContain(
            '{scheduledOn}'
        );
        expect(subscriptionPlanChanged.scheduledMessage).toContain('{note}');
        expect(subscriptionPlanChanged.note).toContain('{note}');
        expect(subscriptionPlanChanged.note.endsWith(' {note}')).toBe(true);
        expect(subscriptionCanceled.message).toContain('{planName}');
        expect(subscriptionCanceled.message).toContain('{periodEnd}');
        expect(subscriptionCanceled.message).toContain('{note}');
        expect(subscriptionCanceled.note).toContain('{note}');
        expect(subscriptionCanceled.note.endsWith(' {note}')).toBe(true);
        expect(subscriptionResumed.message).toContain('{planName}');
    });
});

describe('NotificationService.createWorkspaceInvitation', () => {
    const create = jest.fn(async (data: unknown) => data);
    const messageService = {
        setMessage: jest.fn(
            (key: string, opts?: { properties?: Record<string, string> }) =>
                opts?.properties
                    ? `${key}:${JSON.stringify(opts.properties)}`
                    : key
        ),
    };
    const service = new NotificationService(
        { create } as any,
        {} as any,
        messageService as any,
        { sendToUser: async () => undefined } as any
    );

    it('names the inviter and the workspace, and links to the same accept', async () => {
        await service.createWorkspaceInvitation('invitee-1', 'owner-1', {
            id: 'ws-1',
            name: 'Moc Coffee',
            invitationLink: 'https://app.test/join?token=t',
            invitationId: 'inv-1',
            inviterName: 'Lan',
        });

        const sent = create.mock.calls[0][0] as any;
        expect(messageService.setMessage).toHaveBeenCalledWith(
            'notification.invitation.message',
            { properties: { inviterName: 'Lan', workspaceName: 'Moc Coffee' } }
        );
        expect(sent.metadata.actionUrl).toBe('https://app.test/join?token=t');
        expect(sent.metadata.data).toMatchObject({
            invitationId: 'inv-1',
            workspace: { id: 'ws-1' },
        });
    });
});
