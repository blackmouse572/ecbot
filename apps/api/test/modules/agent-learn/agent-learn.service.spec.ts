jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import {
    ENUM_AGENT_LEARN_ERROR,
    ENUM_AGENT_LEARN_RUN_STATUS as STATUS,
    ENUM_AGENT_LEARN_STEP,
} from '../../../src/modules/agent-learn/enums/agent-learn.enum';
import {
    AGENT_LEARN_QUEUE,
    ENUM_AGENT_LEARN_PROCESS,
} from '../../../src/modules/agent-learn/constants/agent-learn.constant';
import * as Sentry from '@sentry/nestjs';
import { AgentLearnService } from '../../../src/modules/agent-learn/services/agent-learn.service';
import type { IAgentLearnAiEvent } from '../../../src/modules/agent-learn/interfaces/agent-learn.interface';

const WS = 'ws-1';
const account = (id: string, type = 'FACEBOOK_PAGE') => ({
    id,
    type,
    name: `Page ${id}`,
});

const usage = {
    input_tokens: 100,
    output_tokens: 20,
    total_tokens: 120,
};

function aiEvents(): IAgentLearnAiEvent[] {
    return [
        { type: 'step', step: 'choose', status: 'running' },
        {
            type: 'usage',
            usage: { step: 'choose', model: 'decision-model', usage },
        },
        { type: 'step', step: 'extract', status: 'running' },
        {
            type: 'usage',
            usage: { step: 'extract', model: 'write-model', usage },
        },
        {
            type: 'result',
            result: {
                answers: {
                    business_type: { value: 'cafe', confidence: 0.9 },
                } as never,
                facts: {
                    phone: {
                        value: '0901 234 567',
                        quote: 'Gọi 0901 234 567 nha',
                        message_id: 'c0.0.1',
                    },
                    ghost: { value: 'x', quote: 'x', message_id: 'c9.0.0' },
                },
                greeting: 'Chào bạn!',
                escalated: [],
            },
        },
    ];
}

describe('AgentLearnService', () => {
    let run: Record<string, any>;
    let repository: Record<string, jest.Mock>;
    let accounts: { findByWorkspace: jest.Mock };
    let chatbots: { findOne: jest.Mock };
    let adapter: { readForLearning: jest.Mock };
    let registry: { has: jest.Mock; get: jest.Mock };
    let ai: { learn: jest.Mock };
    let cloudTasks: { isConfigured: jest.Mock; enqueue: jest.Mock };
    let notifications: { create: jest.Mock };
    let meter: { check: jest.Mock; record: jest.Mock };
    let service: AgentLearnService;
    let events: IAgentLearnAiEvent[];

    beforeEach(() => {
        (Sentry.captureException as jest.Mock).mockClear();
        run = {
            id: 'run-1',
            status: STATUS.QUEUED,
            accountIds: ['a1'],
            chatsPerChannel: 50,
            createdAt: new Date(),
            workspace: { id: WS, slug: 'lumi' },
            createdBy: { id: 'u1' },
        };
        events = aiEvents();
        repository = {
            findForJob: jest.fn(async () => run),
            claimForJob: jest.fn(async () => true),
            findActive: jest.fn(async () => null),
            findInWorkspace: jest.fn(async () => run),
            createQueued: jest.fn(async d => ({
                id: 'run-new',
                status: STATUS.QUEUED,
                createdAt: new Date(),
                ...d,
            })),
            exists: jest.fn(async () => false),
            flush: jest.fn(async () => undefined),
            deleteCreatedBefore: jest.fn(async () => 2),
        };
        accounts = {
            findByWorkspace: jest.fn(async () => [
                account('a1'),
                account('a2'),
                account('w1', 'WEBSITE'),
            ]),
        };
        chatbots = {
            findOne: jest.fn(async () => ({ id: 'bot-1' })),
        };
        adapter = {
            readForLearning: jest.fn(async () => ({
                profile: ['Tên: Lumi Coffee'],
                chats: [
                    [
                        {
                            id: 'm1',
                            fromShop: false,
                            text: 'Số shop là gì?',
                            at: new Date(),
                        },
                        {
                            id: 'm2',
                            fromShop: true,
                            text: 'Gọi 0901 234 567 nha',
                            at: new Date(),
                        },
                    ],
                ],
            })),
        };
        registry = {
            has: jest.fn((type: string) => type !== 'WEBSITE'),
            get: jest.fn(() => adapter),
        };
        ai = {
            learn: jest.fn(async function* () {
                for (const e of events) yield e;
            }),
        };
        cloudTasks = {
            isConfigured: jest.fn(() => true),
            enqueue: jest.fn(async () => undefined),
        };
        notifications = { create: jest.fn(async () => ({})) };
        meter = {
            check: jest.fn(async () => ({ allowed: true })),
            record: jest.fn(async () => undefined),
        };
        service = new AgentLearnService(
            {} as never,
            repository as never,
            accounts as never,
            chatbots as never,
            registry as never,
            ai as never,
            cloudTasks as never,
            notifications as never,
            { setMessage: (k: string) => k } as never,
            meter as never,
            undefined
        );
    });

    describe('start', () => {
        it('queues a run for the picked channels', async () => {
            const res = await service.start(WS, 'u1', ['a1', 'a2', 'a1']);
            expect(repository.createQueued).toHaveBeenCalledWith({
                workspaceId: WS,
                userId: 'u1',
                accountIds: ['a1', 'a2'],
                chatsPerChannel: 50,
                agentName: null,
            });
            expect(cloudTasks.enqueue).toHaveBeenCalledWith(
                AGENT_LEARN_QUEUE,
                ENUM_AGENT_LEARN_PROCESS.RUN,
                { learnRunId: 'run-new' },
                { taskName: 'agent-learn-run-new' }
            );
            expect(res.status).toBe(STATUS.QUEUED);
        });

        it('keeps the agent name typed on the picker for the draft', async () => {
            const res = await service.start(
                WS,
                'u1',
                ['a1'],
                undefined,
                '  Linh '
            );
            expect(repository.createQueued).toHaveBeenCalledWith(
                expect.objectContaining({ agentName: 'Linh' })
            );
            expect(res.agentName).toBe('Linh');
        });

        it('uses the channel the builder was opened from when none is picked', async () => {
            await service.start(WS, 'u1', [], 'a2');
            expect(repository.createQueued).toHaveBeenCalledWith(
                expect.objectContaining({ accountIds: ['a2'] })
            );
        });

        it('refuses another workspace channel, or one it cannot read', async () => {
            await expect(service.start(WS, 'u1', ['other'])).rejects.toThrow(
                BadRequestException
            );
            await expect(service.start(WS, 'u1', ['w1'])).rejects.toThrow(
                BadRequestException
            );
        });

        it('allows one run at a time, but frees a dead one', async () => {
            const active = {
                ...run,
                status: STATUS.RUNNING,
                startedAt: new Date(),
            };
            repository.findActive.mockResolvedValueOnce(active);
            await expect(service.start(WS, 'u1', ['a1'])).rejects.toThrow(
                ConflictException
            );
            const dead = {
                ...run,
                status: STATUS.RUNNING,
                startedAt: new Date(Date.now() - 60 * 60 * 1000),
            };
            repository.findActive.mockResolvedValueOnce(dead);
            await service.start(WS, 'u1', ['a1']);
            expect(dead.status).toBe(STATUS.FAILED);
            expect(repository.createQueued).toHaveBeenCalled();
        });

        it('refuses a second run that slipped past the check', async () => {
            repository.createQueued.mockRejectedValueOnce(
                new UniqueConstraintViolationException(new Error('dup'))
            );
            await expect(service.start(WS, 'u1', ['a1'])).rejects.toThrow(
                ConflictException
            );
            expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        });

        it('refuses when the workspace has no tokens left', async () => {
            meter.check.mockResolvedValueOnce({ allowed: false });
            await expect(service.start(WS, 'u1', ['a1'])).rejects.toMatchObject(
                {
                    status: 422,
                }
            );
        });
    });

    describe('run', () => {
        it('reads, learns, meters each step and saves the draft', async () => {
            await service.run('run-1');

            expect(adapter.readForLearning).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'a1' }),
                expect.objectContaining({ maxChats: 50 })
            );
            const body = ai.learn.mock.calls[0][0];
            expect(
                body.sources[0].messages.map((m: { id: string }) => m.id)
            ).toEqual(['p0.0', 'c0.0.0', 'c0.0.1']);
            expect(meter.record).toHaveBeenCalledTimes(2);
            expect(meter.record.mock.calls[1][0]).toMatchObject({
                workspaceId: WS,
                model: 'write-model',
            });
            expect(run.status).toBe(STATUS.DONE);
            expect(run.step).toBe(ENUM_AGENT_LEARN_STEP.EXTRACT);
            expect(run.sources).toEqual([
                expect.objectContaining({
                    accountId: 'a1',
                    chats: 1,
                    profileLines: 1,
                }),
            ]);
            // A fact pointing at no line we sent is dropped.
            expect(run.draft.facts).toEqual({
                phone: {
                    value: '0901 234 567',
                    quote: 'Gọi 0901 234 567 nha',
                    source: 'chat',
                    accountId: 'a1',
                    escalated: false,
                },
            });
            expect(notifications.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    recipient: 'u1',
                    metadata: expect.objectContaining({
                        actionUrl: '/lumi/chatbot/create?learnRun=run-1',
                    }),
                })
            );
        });

        it('fails with NOTHING_READ when no channel gave a line', async () => {
            adapter.readForLearning.mockRejectedValueOnce(new Error('token'));
            await service.run('run-1');
            expect(ai.learn).not.toHaveBeenCalled();
            expect(run.status).toBe(STATUS.FAILED);
            expect(run.error).toBe(ENUM_AGENT_LEARN_ERROR.NOTHING_READ);
            expect(run.sources[0].failed).toBe(true);
            // Owners only see "nothing read": the platform's reason goes to Sentry.
            expect(Sentry.captureException).toHaveBeenCalledWith(
                expect.objectContaining({ message: 'token' }),
                expect.objectContaining({
                    tags: { feature: 'agent_learn', platform: 'FACEBOOK_PAGE' },
                    extra: { learnRunId: 'run-1', accountId: 'a1' },
                })
            );
        });

        it('fails with AI_FAILED when the workflow sends no result', async () => {
            events = events.filter(e => e.type !== 'result');
            await service.run('run-1');
            expect(run.status).toBe(STATUS.FAILED);
            expect(run.error).toBe(ENUM_AGENT_LEARN_ERROR.AI_FAILED);
        });

        it('stops quietly when the owner cancelled mid-run', async () => {
            repository.exists.mockResolvedValue(true);
            await service.run('run-1');
            expect(run.draft).toBeUndefined();
            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('does not start a run twice', async () => {
            repository.claimForJob.mockResolvedValueOnce(false);
            await service.run('run-1');
            expect(repository.findForJob).not.toHaveBeenCalled();
            expect(adapter.readForLearning).not.toHaveBeenCalled();
        });

        it('claims the run in one update, taking back only a dead one', async () => {
            await service.run('run-1');
            const [id, staleBefore] = repository.claimForJob.mock.calls[0];
            expect(id).toBe('run-1');
            expect(Date.now() - staleBefore.getTime()).toBeGreaterThanOrEqual(
                15 * 60 * 1000 - 1000
            );
        });

        it('keeps a cancel that lands while the workflow fails', async () => {
            ai.learn.mockImplementationOnce(async function* () {
                yield { type: 'step', step: 'choose', status: 'running' };
                throw new Error('socket hang up');
            });
            // The owner cancelled while apps/ai was still working.
            repository.exists
                .mockResolvedValueOnce(false)
                .mockResolvedValue(true);
            await service.run('run-1');
            expect(run.status).not.toBe(STATUS.FAILED);
            expect(notifications.create).not.toHaveBeenCalled();
        });
    });

    it('cancel keeps a failed run as it is', async () => {
        run.status = STATUS.FAILED;
        await service.cancel(WS, 'run-1');
        expect(run.status).toBe(STATUS.FAILED);
        run.status = STATUS.RUNNING;
        await service.cancel(WS, 'run-1');
        expect(run.status).toBe(STATUS.CANCELLED);
    });

    it('get shows the draft only once done', async () => {
        run.status = STATUS.RUNNING;
        run.draft = { facts: {} };
        expect((await service.get(WS, 'run-1')).draft).toBeUndefined();
    });

    describe('linkChatbot', () => {
        it('links a done run to the agent made from its draft', async () => {
            run.status = STATUS.DONE;
            run.draft = { facts: { phone: {} } };
            const res = await service.linkChatbot(WS, 'run-1', 'bot-1');
            expect(repository.findInWorkspace).toHaveBeenCalledWith(
                WS,
                'run-1',
                true
            );
            expect(res.draft).toEqual({ facts: { phone: {} } });
            expect(chatbots.findOne).toHaveBeenCalledWith({
                id: 'bot-1',
                workspace: WS,
                deletedAt: null,
            });
            expect(run.chatbot).toEqual({ id: 'bot-1' });
            expect(repository.flush).toHaveBeenCalled();
            expect(res.chatbotId).toBe('bot-1');
        });

        it('refuses a run that is not done', async () => {
            run.status = STATUS.RUNNING;
            await expect(
                service.linkChatbot(WS, 'run-1', 'bot-1')
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(run.chatbot).toBeUndefined();
        });

        it('refuses an agent outside the workspace', async () => {
            run.status = STATUS.DONE;
            chatbots.findOne.mockResolvedValueOnce(null);
            await expect(
                service.linkChatbot(WS, 'run-1', 'bot-x')
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(run.chatbot).toBeUndefined();
        });
    });

    it('get hides an agent that was deleted', async () => {
        run.status = STATUS.DONE;
        run.chatbot = { id: 'bot-1', deletedAt: new Date() };
        expect((await service.get(WS, 'run-1')).chatbotId).toBeNull();
        run.chatbot = { id: 'bot-1' };
        expect((await service.get(WS, 'run-1')).chatbotId).toBe('bot-1');
    });
});
