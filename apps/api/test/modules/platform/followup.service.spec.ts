import {
    BadRequestException,
    UnprocessableEntityException,
} from '@nestjs/common';
import {
    ENUM_FOLLOWUP_PROCESS,
    ENUM_FOLLOWUP_SKIP_REASON,
    ENUM_FOLLOWUP_STATUS,
} from '@app/modules/platform/constants/followup.constant';
import { IFollowupJob } from '@app/modules/platform/interfaces/followup.interface';
import { FollowupService } from '@app/modules/platform/services/followup.service';
import { ChatbotTimezoneService } from '@app/modules/chatbot/services/chatbot-timezone.service';
import { ENUM_CUSTOMER_MARKETING_PERMISSION } from '@app/modules/customer/enums/customer-marketing.enum';
import { followupRow, makeFollowupRepository } from './followup.fixtures';

const jobData: IFollowupJob = {
    conversationId: 'conv-1',
    chatbotId: 'cb-1',
    userId: 'psid-1',
    providerId: 'acc-1',
    customerId: 'cust-1',
    contactPointId: 'cp-1',
    prompt: 'check payment',
    reason: 'payment_check',
};

function buildService(
    rows: any[] = [],
    agentTimezone?: string,
    conversationTimezone?: string
) {
    const conversationService = {
        findOneById: jest.fn().mockResolvedValue({
            id: 'conv-1',
            chatbot: { id: 'cb-1', timezone: agentTimezone },
            timezone: conversationTimezone,
        }),
    };
    const moduleRef = { get: jest.fn().mockReturnValue(conversationService) };
    const timezoneService = new ChatbotTimezoneService({
        get: () => 'Asia/Ho_Chi_Minh',
    } as any);
    const cloudTasksClient = {
        enqueue: jest.fn().mockResolvedValue(undefined),
        deleteTask: jest.fn().mockResolvedValue(undefined),
    };
    const followupRepository = makeFollowupRepository(rows);

    return {
        service: new FollowupService(
            cloudTasksClient as any,
            followupRepository as any,
            {} as any, // accountService
            {} as any, // chatbotAIService
            {} as any, // messageRepository
            {} as any, // registry
            {} as any, // manifestBuilder
            {} as any, // streaming
            moduleRef as any,
            {} as any, // turnContext
            timezoneService,
            {} as any, // toolInvocationRepository
            { findByCustomer: async () => null } as any
        ),
        cloudTasksClient,
        followupRepository,
        conversationService,
    };
}

describe('FollowupService', () => {
    afterEach(() => jest.restoreAllMocks());

    it('schedule() persists a SCHEDULED row and enqueues a Cloud Task carrying its id', async () => {
        const { service, cloudTasksClient, followupRepository } =
            buildService();

        const id = await service.schedule(jobData, { delayMinutes: 30 });

        expect(followupRepository.rows).toEqual([
            expect.objectContaining({
                id,
                prompt: 'check payment',
                reason: 'payment_check',
                status: ENUM_FOLLOWUP_STATUS.SCHEDULED,
            }),
        ]);
        expect(cloudTasksClient.enqueue).toHaveBeenCalledWith(
            'followup',
            ENUM_FOLLOWUP_PROCESS.FIRE,
            { ...jobData, followupId: id },
            {
                taskName: `followup-${id}`,
                scheduleTime: expect.any(Date),
            }
        );
    });

    it('schedule() preserves triggerMessageId on both the row and the payload', async () => {
        const { service, cloudTasksClient, followupRepository } =
            buildService();

        await service.schedule(
            { ...jobData, triggerMessageId: 'msg-9' },
            { delayMinutes: 30 }
        );

        expect(followupRepository.rows[0].triggerMessageId).toBe('msg-9');
        expect(cloudTasksClient.enqueue).toHaveBeenCalledWith(
            'followup',
            ENUM_FOLLOWUP_PROCESS.FIRE,
            expect.objectContaining({ triggerMessageId: 'msg-9' }),
            expect.anything()
        );
    });

    it('schedule() drops the row when the enqueue fails so nothing shows as pending', async () => {
        const { service, cloudTasksClient, followupRepository } =
            buildService();
        const error = new Error('cloud tasks down');
        cloudTasksClient.enqueue.mockRejectedValue(error);

        await expect(
            service.schedule(jobData, { delayMinutes: 30 })
        ).rejects.toBe(error);
        expect(followupRepository.rows).toEqual([]);
    });

    it('schedule() rejects with a 400 once the conversation already has 5 pending follow-ups', async () => {
        const rows = Array.from({ length: 5 }, (_, i) =>
            followupRow({ id: `f-${i}`, reason: `reason_${i}` })
        );
        const { service, cloudTasksClient, followupRepository } =
            buildService(rows);

        const promise = service.schedule(jobData, { delayMinutes: 30 });

        await expect(promise).rejects.toBeInstanceOf(BadRequestException);
        await expect(promise).rejects.toThrow(
            'followup.schedule.error.tooManyPending'
        );
        expect(cloudTasksClient.enqueue).not.toHaveBeenCalled();
        expect(followupRepository.rows).toHaveLength(5);
    });

    it('schedule() still allows scheduling with 4 pending follow-ups (below the cap)', async () => {
        const rows = Array.from({ length: 4 }, (_, i) =>
            followupRow({ id: `f-${i}`, reason: `reason_${i}` })
        );
        const { service, cloudTasksClient } = buildService(rows);

        await expect(
            service.schedule(jobData, { delayMinutes: 30 })
        ).resolves.toEqual(expect.any(String));
        expect(cloudTasksClient.enqueue).toHaveBeenCalled();
    });

    it('schedule() counts FAILED follow-ups (still pending retry) toward the cap', async () => {
        const rows = [
            ...Array.from({ length: 4 }, (_, i) =>
                followupRow({ id: `f-${i}`, reason: `reason_${i}` })
            ),
            followupRow({
                id: 'f-failed',
                status: ENUM_FOLLOWUP_STATUS.FAILED,
                reason: 'reason_failed',
            }),
        ];
        const { service, cloudTasksClient } = buildService(rows);

        await expect(
            service.schedule(jobData, { delayMinutes: 30 })
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(cloudTasksClient.enqueue).not.toHaveBeenCalled();
    });

    it('schedule() replaces a pending follow-up with the same reason instead of stacking it', async () => {
        const rows = [
            followupRow({ id: 'f-old', reason: 'Payment_Check ' }),
            followupRow({ id: 'f-other', reason: 'delivery_check' }),
            followupRow({
                id: 'f-elsewhere',
                conversation: { id: 'other-conv', senderName: 'Bob' },
            }),
        ];
        const { service, cloudTasksClient, followupRepository } =
            buildService(rows);

        const id = await service.schedule(jobData, { delayMinutes: 30 });

        const statusOf = (rowId: string) =>
            followupRepository.rows.find(r => r.id === rowId)?.status;
        expect(statusOf('f-old')).toBe(ENUM_FOLLOWUP_STATUS.CANCELLED);
        expect(cloudTasksClient.deleteTask).toHaveBeenCalledWith(
            'followup',
            'followup-f-old'
        );
        expect(statusOf('f-other')).toBe(ENUM_FOLLOWUP_STATUS.SCHEDULED);
        expect(statusOf('f-elsewhere')).toBe(ENUM_FOLLOWUP_STATUS.SCHEDULED);
        expect(statusOf(id)).toBe(ENUM_FOLLOWUP_STATUS.SCHEDULED);
    });

    it('schedule() keeps the old same-reason follow-up when the new enqueue fails', async () => {
        const rows = [followupRow({ id: 'f-old' })];
        const { service, cloudTasksClient, followupRepository } =
            buildService(rows);
        cloudTasksClient.enqueue.mockRejectedValue(new Error('down'));

        await expect(
            service.schedule(jobData, { delayMinutes: 30 })
        ).rejects.toThrow('down');
        expect(followupRepository.rows).toEqual([
            expect.objectContaining({
                id: 'f-old',
                status: ENUM_FOLLOWUP_STATUS.SCHEDULED,
            }),
        ]);
        expect(cloudTasksClient.deleteTask).not.toHaveBeenCalled();
    });

    it('schedule() still reports the new follow-up when cancelling the old one fails', async () => {
        const rows = [followupRow({ id: 'f-old' })];
        const { service, cloudTasksClient, followupRepository } =
            buildService(rows);
        cloudTasksClient.deleteTask.mockRejectedValue(
            Object.assign(new Error('unavailable'), { code: 14 })
        );

        const id = await service.schedule(jobData, { delayMinutes: 30 });

        expect(followupRepository.rows.map(r => r.id)).toContain(id);
    });

    it('schedule() replaces before counting, so a same-reason follow-up fits under the cap', async () => {
        const rows = Array.from({ length: 5 }, (_, i) =>
            followupRow({ id: `f-${i}`, reason: `reason_${i}` })
        );
        rows[0].reason = jobData.reason;
        const { service, cloudTasksClient } = buildService(rows);

        await expect(
            service.schedule(jobData, { delayMinutes: 30 })
        ).resolves.toEqual(expect.any(String));
        expect(cloudTasksClient.enqueue).toHaveBeenCalled();
    });

    it("schedule() ignores another conversation's pending follow-ups when counting the cap", async () => {
        const rows = Array.from({ length: 5 }, (_, i) =>
            followupRow({
                id: `f-${i}`,
                conversation: { id: 'other-conv', senderName: 'Bob' },
            })
        );
        const { service, cloudTasksClient } = buildService(rows);

        await expect(
            service.schedule(jobData, { delayMinutes: 30 })
        ).resolves.toEqual(expect.any(String));
        expect(cloudTasksClient.enqueue).toHaveBeenCalled();
    });

    it('cancel() deletes the Cloud Task and records CANCELLED', async () => {
        const rows = [followupRow({ id: 'f-1' })];
        const { service, cloudTasksClient } = buildService(rows);

        expect(await service.cancel('f-1', 'conv-1')).toBe(true);
        expect(cloudTasksClient.deleteTask).toHaveBeenCalledWith(
            'followup',
            'followup-f-1'
        );
        expect(rows[0].status).toBe(ENUM_FOLLOWUP_STATUS.CANCELLED);
        expect(rows[0].cancelledAt).toBeInstanceOf(Date);
    });

    it('cancel() returns false when no followup exists', async () => {
        const { service, cloudTasksClient } = buildService([
            followupRow({ id: 'other' }),
        ]);

        expect(await service.cancel('f-1', 'conv-1')).toBe(false);
        expect(cloudTasksClient.deleteTask).not.toHaveBeenCalled();
    });

    it('cancel() returns false once the followup has already fired', async () => {
        const { service, cloudTasksClient } = buildService([
            followupRow({
                id: 'f-1',
                status: ENUM_FOLLOWUP_STATUS.COMPLETED,
            }),
        ]);

        expect(await service.cancel('f-1', 'conv-1')).toBe(false);
        expect(cloudTasksClient.deleteTask).not.toHaveBeenCalled();
    });

    it('cancel() still works while a failed followup is awaiting retry', async () => {
        const rows = [
            followupRow({ id: 'f-1', status: ENUM_FOLLOWUP_STATUS.FAILED }),
        ];
        const { service, cloudTasksClient } = buildService(rows);

        expect(await service.cancel('f-1', 'conv-1')).toBe(true);
        expect(cloudTasksClient.deleteTask).toHaveBeenCalledWith(
            'followup',
            'followup-f-1'
        );
        expect(rows[0].status).toBe(ENUM_FOLLOWUP_STATUS.CANCELLED);
    });

    it('cancel() treats a delete race as a successful cancellation', async () => {
        const { service, cloudTasksClient } = buildService([
            followupRow({ id: 'f-1' }),
        ]);
        cloudTasksClient.deleteTask.mockRejectedValue(
            Object.assign(new Error('task disappeared'), { code: 5 })
        );

        expect(await service.cancel('f-1', 'conv-1')).toBe(true);
    });

    it('cancel() returns false when the followup belongs to a different conversation', async () => {
        const { service, cloudTasksClient } = buildService([
            followupRow({ id: 'f-1', conversation: { id: 'conv-1' } }),
        ]);

        expect(await service.cancel('f-1', 'other-conv')).toBe(false);
        expect(cloudTasksClient.deleteTask).not.toHaveBeenCalled();
    });

    it('findScheduledByConversation() + mapPending() return only pending followups with remaining minutes', async () => {
        const now = 1_000_000_000_000;
        jest.spyOn(Date, 'now').mockReturnValue(now);
        const { service } = buildService([
            followupRow({
                id: 'f-1',
                reason: 'payment_check',
                scheduledAt: new Date(now + 20 * 60_000),
            }),
            followupRow({
                id: 'f-done',
                status: ENUM_FOLLOWUP_STATUS.COMPLETED,
                scheduledAt: new Date(now + 5 * 60_000),
            }),
            followupRow({
                id: 'f-2',
                conversation: { id: 'other', senderName: 'Bob' },
                scheduledAt: new Date(now + 60_000),
            }),
        ]);

        const followups = await service.findScheduledByConversation('conv-1');

        expect(service.mapPending(followups)).toEqual([
            { followupId: 'f-1', reason: 'payment_check', firesInMinutes: 20 },
        ]);
    });

    describe('a nudge to a customer who asked the price', () => {
        const createdAt = new Date('2026-12-08T03:30:00Z');

        function fireNudge(
            latestInboundId: string,
            pausedState: object | null = null,
            lastContactAt: Date | null = null
        ) {
            const rows = [
                followupRow({
                    id: 'f-nudge',
                    reason: 'abandoned_intent:pg-1',
                    status: ENUM_FOLLOWUP_STATUS.SCHEDULED,
                    triggerMessageId: 'm-1',
                    createdAt,
                }),
            ];
            const findLatestInbound = jest
                .fn()
                .mockResolvedValue({ id: latestInboundId });
            const conversationService = {
                findOneById: jest.fn().mockResolvedValue({
                    id: 'conv-1',
                    botEnabled: true,
                    status: 'OPEN',
                }),
            };
            const service = new FollowupService(
                {} as any,
                makeFollowupRepository(rows) as any,
                {} as any,
                {} as any,
                { findLatestInbound } as any,
                {} as any,
                {} as any,
                {} as any,
                { get: jest.fn().mockReturnValue(conversationService) } as any,
                {} as any,
                {} as any,
                {} as any,
                {
                    findByCustomer: async () => pausedState,
                    lastProactiveContactAt: async () => lastContactAt,
                } as any
            );
            const recordOutcome = jest
                .spyOn(service as any, 'recordOutcome')
                .mockResolvedValue(undefined);
            const deliver = jest
                .spyOn(service as any, 'generateAndDeliver')
                .mockResolvedValue(undefined);
            return { service, recordOutcome, deliver };
        }

        // Also a message sent while the nudge was being planned, before
        // its row existed.
        it('is dropped once the customer wrote again', async () => {
            const { service, recordOutcome, deliver } = fireNudge('m-2');

            await service.fire({ ...jobData, followupId: 'f-nudge' });

            expect(recordOutcome).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'f-nudge' }),
                'conv-1',
                {
                    status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                    outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_REPLIED,
                }
            );
            expect(deliver).not.toHaveBeenCalled();
        });

        it('goes out while the customer stays quiet', async () => {
            const { service, deliver } = fireNudge('m-1');

            await service.fire({ ...jobData, followupId: 'f-nudge' });

            expect(deliver).toHaveBeenCalled();
        });

        // A nudge is an offer: Tạm ngưng stops it, as #802 does at planning.
        it('is dropped once the customer paused messages', async () => {
            const { service, recordOutcome, deliver } = fireNudge('m-1', {
                permission: ENUM_CUSTOMER_MARKETING_PERMISSION.PAUSED,
                permissionUntil: new Date(Date.now() + 86_400_000),
                hostile: false,
            });

            await service.fire({ ...jobData, followupId: 'f-nudge' });

            expect(recordOutcome).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'f-nudge' }),
                'conv-1',
                {
                    status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                    outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_PAUSED,
                }
            );
            expect(deliver).not.toHaveBeenCalled();
        });

        it('is held back when we already messaged them in the last 20 hours', async () => {
            const { service, recordOutcome, deliver } = fireNudge(
                'm-1',
                null,
                new Date(Date.now() - 19 * 3_600_000)
            );

            await service.fire({ ...jobData, followupId: 'f-nudge' });

            expect(recordOutcome).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'f-nudge' }),
                'conv-1',
                {
                    status: ENUM_FOLLOWUP_STATUS.SKIPPED,
                    outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.CONTACTED_TODAY,
                }
            );
            expect(deliver).not.toHaveBeenCalled();
        });

        it('goes out once 20 hours have passed since our last message', async () => {
            const { service, deliver } = fireNudge(
                'm-1',
                null,
                new Date(Date.now() - 21 * 3_600_000)
            );

            await service.fire({ ...jobData, followupId: 'f-nudge' });

            expect(deliver).toHaveBeenCalled();
        });
    });

    describe('a customer who does not want messages from us', () => {
        function fireFor(state: object | null, customerId: string | null) {
            const rows = [
                followupRow({
                    id: 'f-1',
                    reason: 'booking_intent',
                    status: ENUM_FOLLOWUP_STATUS.SCHEDULED,
                }),
            ];
            const conversationService = {
                findOneById: jest.fn().mockResolvedValue({
                    id: 'conv-1',
                    botEnabled: true,
                    status: 'OPEN',
                }),
            };
            const findByCustomer = jest.fn().mockResolvedValue(state);
            const lastProactiveContactAt = jest
                .fn()
                .mockResolvedValue(new Date());
            const moduleRef = {
                get: jest.fn().mockReturnValue(conversationService),
            };
            const service = new FollowupService(
                {} as any,
                makeFollowupRepository(rows) as any,
                {} as any,
                {} as any,
                {} as any,
                {} as any,
                {} as any,
                {} as any,
                moduleRef as any,
                {} as any,
                {} as any,
                {} as any,
                { findByCustomer, lastProactiveContactAt } as any
            );
            const recordOutcome = jest
                .spyOn(service as any, 'recordOutcome')
                .mockResolvedValue(undefined);
            const deliver = jest
                .spyOn(service as any, 'generateAndDeliver')
                .mockResolvedValue(undefined);
            const run = () =>
                service.fire({ ...jobData, customerId, followupId: 'f-1' });
            return { run, recordOutcome, deliver, findByCustomer };
        }

        const skippedWith = (reason: ENUM_FOLLOWUP_SKIP_REASON) => [
            expect.objectContaining({ id: 'f-1' }),
            'conv-1',
            { status: ENUM_FOLLOWUP_STATUS.SKIPPED, outcomeReason: reason },
        ];

        it('is skipped once the customer said "dừng"', async () => {
            const { run, recordOutcome, deliver } = fireFor(
                {
                    permission: ENUM_CUSTOMER_MARKETING_PERMISSION.STOPPED,
                    hostile: false,
                },
                'cust-1'
            );

            await run();

            expect(recordOutcome).toHaveBeenCalledWith(
                ...skippedWith(ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_STOPPED)
            );
            expect(deliver).not.toHaveBeenCalled();
        });

        // Marking Khó chịu also stops them (STOPPED wins); this is the state
        // after an operator lifts the stop but leaves the flag on.
        it('is skipped when the customer is still marked Khó chịu', async () => {
            const { run, recordOutcome, deliver } = fireFor(
                {
                    permission: ENUM_CUSTOMER_MARKETING_PERMISSION.PENDING,
                    hostile: true,
                },
                'cust-1'
            );

            await run();

            expect(recordOutcome).toHaveBeenCalledWith(
                ...skippedWith(ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_HOSTILE)
            );
            expect(deliver).not.toHaveBeenCalled();
        });

        // Tạm ngưng pauses offers; a check-in the customer agreed to is service.
        it('still goes out while offers are only paused', async () => {
            const { run, deliver } = fireFor(
                {
                    permission: ENUM_CUSTOMER_MARKETING_PERMISSION.PAUSED,
                    hostile: false,
                },
                'cust-1'
            );

            await run();

            expect(deliver).toHaveBeenCalled();
        });

        it('goes out when the customer has no marketing state yet', async () => {
            const { run, deliver } = fireFor(null, 'cust-1');

            await run();

            expect(deliver).toHaveBeenCalled();
        });

        // A check-in the customer agreed to is service: never crowded out.
        it('goes out even when we messaged them earlier today', async () => {
            const { run, deliver } = fireFor(null, 'cust-1');

            await run();

            expect(deliver).toHaveBeenCalled();
        });

        it('goes out to an anonymous visitor without looking up a state', async () => {
            const { run, deliver, findByCustomer } = fireFor(null, null);

            await run();

            expect(findByCustomer).not.toHaveBeenCalled();
            expect(deliver).toHaveBeenCalled();
        });
    });

    it('skips a follow-up when replies are paused on the channel', async () => {
        const account = {
            id: 'acc-1',
            type: 'telegram',
            repliesPaused: true,
            chatbot: { id: 'cb-1', workspace: { id: 'ws-1' } },
        };
        const streamChat = jest.fn();
        const service = new FollowupService(
            {} as any,
            makeFollowupRepository([]) as any,
            { findOne: jest.fn().mockResolvedValue(account) } as any,
            { streamChat } as any,
            {} as any,
            {
                get: jest.fn().mockReturnValue({
                    capabilities: {
                        reply: { audience: 'private', maxChars: 2000 },
                    },
                }),
            } as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            { findByCustomer: async () => null } as any
        );
        const recordOutcome = jest
            .spyOn(service as any, 'recordOutcome')
            .mockResolvedValue(undefined);

        await (service as any).generateAndDeliver(null, jobData);

        expect(recordOutcome).toHaveBeenCalledWith(null, 'conv-1', {
            status: ENUM_FOLLOWUP_STATUS.SKIPPED,
            outcomeReason: ENUM_FOLLOWUP_SKIP_REASON.REPLIES_PAUSED,
        });
        expect(streamChat).not.toHaveBeenCalled();
    });

    it('keeps the image a follow-up sends on the persisted message', async () => {
        const insertPendingOutbound = jest
            .fn()
            .mockResolvedValue({ id: 'out-1' });
        const account = {
            id: 'acc-1',
            type: 'telegram',
            chatbot: { id: 'cb-1', workspace: { id: 'ws-1' } },
        };
        const image = [{ type: 'image', url: 'https://kb/shirt.jpg' }];
        const history = [{ role: 'user', content: '[image: A white shirt]' }];
        const streamChat = jest.fn().mockResolvedValue({});
        const turnContext = { build: jest.fn().mockResolvedValue({ history }) };
        const service = new FollowupService(
            {} as any,
            makeFollowupRepository([]) as any,
            { findOne: jest.fn().mockResolvedValue(account) } as any,
            { streamChat } as any,
            { insertPendingOutbound } as any,
            {
                get: jest.fn().mockReturnValue({
                    capabilities: {
                        reply: { audience: 'private', maxChars: 2000 },
                    },
                }),
            } as any,
            { build: jest.fn().mockResolvedValue([]) } as any,
            {
                deliver: jest.fn(async (p: any) => {
                    await p.onSegmentPersist('', image);
                    return {};
                }),
            } as any,
            {} as any,
            turnContext as any,
            {} as any, // timezoneService
            {} as any, // toolInvocationRepository
            { findByCustomer: async () => null } as any
        );
        jest.spyOn(service as any, 'recordOutcome').mockResolvedValue(
            undefined
        );

        await (service as any).generateAndDeliver(null, jobData);

        // A follow-up answers no burst: all recent rows are its history.
        expect(turnContext.build).toHaveBeenCalledWith(
            'conv-1',
            { texts: [] },
            'cb-1'
        );
        expect(streamChat.mock.calls[0][0].history).toBe(history);

        expect(insertPendingOutbound).toHaveBeenCalledWith(
            'conv-1',
            expect.any(String),
            expect.objectContaining({ attachments: image })
        );
    });
    describe('the follow-up turn', () => {
        const scheduledRow = followupRow({
            id: 'f-1',
            reason: 'booking_intent',
            prompt: 'Ask Ngoc to confirm the table for 10',
            createdAt: new Date('2026-12-01T11:58:00Z'),
        });

        function buildFiringService(invocations: any[]) {
            const account = {
                id: 'acc-1',
                type: 'telegram',
                chatbot: { id: 'cb-1', workspace: { id: 'ws-1' } },
            };
            const streamChat = jest.fn().mockResolvedValue({});
            const toolInvocationRepository = {
                findSucceededInConversationSince: jest
                    .fn()
                    .mockResolvedValue(invocations),
            };
            const service = new FollowupService(
                {} as any,
                makeFollowupRepository([]) as any,
                { findOne: jest.fn().mockResolvedValue(account) } as any,
                { streamChat } as any,
                {} as any,
                {
                    get: jest.fn().mockReturnValue({
                        capabilities: {
                            reply: { audience: 'private', maxChars: 2000 },
                        },
                    }),
                } as any,
                { build: jest.fn().mockResolvedValue([]) } as any,
                { deliver: jest.fn().mockResolvedValue({}) } as any,
                {} as any,
                {
                    build: jest.fn().mockResolvedValue({ history: [] }),
                } as any,
                {} as any, // timezoneService
                toolInvocationRepository as any,
                { findByCustomer: async () => null } as any
            );
            jest.spyOn(service as any, 'recordOutcome').mockResolvedValue(
                undefined
            );
            return { service, streamChat, toolInvocationRepository };
        }

        it('shows the bot what tools did since the follow-up was scheduled', async () => {
            const { service, streamChat, toolInvocationRepository } =
                buildFiringService([
                    {
                        actionName: 'create_reservation',
                        tool: { slug: 'moc-booking' },
                        outputResult: [
                            { text: '{"code":"MOC-WNF5","time":"19:00"}' },
                        ],
                        createdAt: new Date('2026-12-01T12:03:08Z'),
                    },
                ]);

            await (service as any).generateAndDeliver(scheduledRow, jobData);

            expect(
                toolInvocationRepository.findSucceededInConversationSince
            ).toHaveBeenCalledWith(
                'conv-1',
                // A day back from scheduling: the booking can come earlier in
                // that turn, or before an earlier follow-up this one replaced.
                new Date('2026-11-30T11:58:00Z'),
                8
            );
            const message: string = streamChat.mock.calls[0][0].message;
            expect(message).toContain(jobData.prompt);
            expect(message).toContain('create_reservation');
            expect(message).toContain('MOC-WNF5');
            expect(message).toContain('end_without_reply');
        });

        it('still asks the bot to check the need is open when no tool ran', async () => {
            const { service, streamChat } = buildFiringService([]);

            await (service as any).generateAndDeliver(scheduledRow, jobData);

            const message: string = streamChat.mock.calls[0][0].message;
            expect(message).toContain(jobData.prompt);
            expect(message).toContain('end_without_reply');
            expect(message).not.toContain('Tools that ran');
        });

        it('keeps a long tool result short', async () => {
            const { service, streamChat } = buildFiringService([
                {
                    actionName: 'search',
                    tool: { slug: 'kb' },
                    outputResult: { text: 'x'.repeat(5_000) },
                    createdAt: new Date('2026-12-01T12:03:08Z'),
                },
            ]);

            await (service as any).generateAndDeliver(scheduledRow, jobData);

            const message: string = streamChat.mock.calls[0][0].message;
            expect(message.length).toBeLessThan(1_500);
        });
    });

    describe('schedule() at a wall-clock time', () => {
        // 2026-10-13 23:50 in Asia/Ho_Chi_Minh (UTC+7).
        const askedAt = Date.parse('2026-10-13T16:50:00Z');

        beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(askedAt));

        const scheduledAtOf = (followupRepository: any) =>
            (followupRepository.createScheduled.mock.calls[0][0] as any)
                .scheduledAt as Date;

        it('resolves "tomorrow 09:00" in the agent timezone across midnight', async () => {
            const { service, followupRepository, cloudTasksClient } =
                buildService();

            await service.schedule(jobData, { at: '2026-10-14T09:00' });

            const scheduledAt = scheduledAtOf(followupRepository);
            expect(scheduledAt.toISOString()).toBe('2026-10-14T02:00:00.000Z');
            expect(scheduledAt.getTime() - askedAt).toBe(
                (9 * 60 + 10) * 60_000
            );
            expect(cloudTasksClient.enqueue).toHaveBeenCalledWith(
                'followup',
                ENUM_FOLLOWUP_PROCESS.FIRE,
                expect.anything(),
                expect.objectContaining({ scheduleTime: scheduledAt })
            );
        });

        it("uses the agent's own timezone over APP_TIMEZONE", async () => {
            const { service, followupRepository } = buildService(
                [],
                'Asia/Tokyo'
            );

            await service.schedule(jobData, { at: '2026-10-14T09:00' });

            expect(scheduledAtOf(followupRepository).toISOString()).toBe(
                '2026-10-14T00:00:00.000Z'
            );
        });

        // #292: "remind me tomorrow 9" means 9 in the customer's zone.
        it("uses the conversation's own timezone over the agent's", async () => {
            const { service, followupRepository } = buildService(
                [],
                'Asia/Tokyo',
                'America/New_York'
            );

            await service.schedule(jobData, { at: '2026-10-14T09:00' });

            expect(scheduledAtOf(followupRepository).toISOString()).toBe(
                '2026-10-14T13:00:00.000Z'
            );
        });

        it('rejects a time that has already passed and creates no row', async () => {
            const { service, followupRepository, cloudTasksClient } =
                buildService();

            // 09:00 today was ~15 hours ago in Vietnam.
            const promise = service.schedule(jobData, {
                at: '2026-10-13T09:00',
            });

            await expect(promise).rejects.toBeInstanceOf(
                UnprocessableEntityException
            );
            await expect(promise).rejects.toThrow(
                'followup.schedule.error.atNotInFuture'
            );
            expect(followupRepository.rows).toEqual([]);
            expect(cloudTasksClient.enqueue).not.toHaveBeenCalled();
        });

        it('rejects a time less than a minute ahead', async () => {
            const { service } = buildService();

            await expect(
                service.schedule(jobData, { at: '2026-10-13T23:50' })
            ).rejects.toThrow('followup.schedule.error.atNotInFuture');
        });

        it('rejects a time more than 30 days ahead', async () => {
            const { service } = buildService();

            await expect(
                service.schedule(jobData, { at: '2026-11-13T09:00' })
            ).rejects.toThrow('followup.schedule.error.atTooFar');
        });

        it('rejects a date that does not exist', async () => {
            const { service } = buildService();

            await expect(
                service.schedule(jobData, { at: '2026-02-30T09:00' })
            ).rejects.toThrow('followup.schedule.error.atInvalid');
        });

        it('rejects when the conversation does not exist', async () => {
            const { service, conversationService, followupRepository } =
                buildService();
            conversationService.findOneById.mockResolvedValue(null);

            await expect(
                service.schedule(jobData, { at: '2026-10-14T09:00' })
            ).rejects.toThrow('followup.schedule.error.conversationNotFound');
            expect(followupRepository.rows).toEqual([]);
        });

        it('applies the pending cap to wall-clock follow-ups too', async () => {
            const rows = Array.from({ length: 5 }, (_, i) =>
                followupRow({ id: `f-${i}`, reason: `reason_${i}` })
            );
            const { service, cloudTasksClient } = buildService(rows);

            await expect(
                service.schedule(jobData, { at: '2026-10-14T09:00' })
            ).rejects.toThrow('followup.schedule.error.tooManyPending');
            expect(cloudTasksClient.enqueue).not.toHaveBeenCalled();
        });

        it('keeps the delay path relative to now, unchanged', async () => {
            const { service, followupRepository } = buildService();

            await service.schedule(jobData, { delayMinutes: 30 });

            expect(scheduledAtOf(followupRepository).getTime()).toBe(
                askedAt + 30 * 60_000
            );
        });
    });
});
