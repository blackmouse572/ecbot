import { HttpException, HttpStatus } from '@nestjs/common';
import { ENUM_ACCOUNT_HISTORY_IMPORT_STATUS as STATUS } from '@app/modules/account/enums/account-history-import.enum';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { HistoryImportService } from '../../../src/modules/platform/services/history-import.service';
import {
    ENUM_HISTORY_IMPORT_PROCESS,
    HISTORY_IMPORT_CHUNK_SIZE,
    HISTORY_IMPORT_MAX_FAILURES,
    HISTORY_IMPORT_QUEUE,
    HISTORY_IMPORT_QUEUED_POLL_MS,
} from '../../../src/modules/platform/constants/history-import.constant';

const WORKSPACE = 'ws-1';

function makeAccount(withAgent = true) {
    return {
        id: 'acc-1',
        type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
        externalId: 'page-1',
        deletedAt: null,
        chatbot: withAgent
            ? { id: 'bot-1', deletedAt: null, workspace: { id: WORKSPACE } }
            : null,
    };
}

function makeJob(overrides: Record<string, unknown> = {}) {
    return {
        id: 'imp-1',
        status: STATUS.RUNNING,
        days: 90,
        since: new Date('2026-09-01T00:00:00Z'),
        conversationIds: null as string[] | null,
        total: null as number | null,
        done: 0,
        messages: 0,
        newCustomers: 0,
        failures: 0,
        startedAt: null,
        finishedAt: null,
        lastError: null,
        createdAt: new Date(),
        account: makeAccount(),
        ...overrides,
    };
}

const event = (mid: string, senderId: string) => ({
    kind: 'message' as const,
    accountKey: 'page-1',
    senderId,
    recipientId: 'page-1',
    externalMessageId: mid,
    text: 'hi',
    timestamp: new Date('2026-10-01T00:00:00Z'),
    raw: {},
});

const rateLimited = () =>
    new HttpException(
        {
            upstreamStatus: 400,
            platformError: { error: { code: 613 } },
        },
        HttpStatus.BAD_GATEWAY
    );

describe('HistoryImportService', () => {
    let job: ReturnType<typeof makeJob>;
    let repository: Record<string, jest.Mock>;
    let adapter: Record<string, jest.Mock>;
    let processor: { process: jest.Mock };
    let customers: { findCustomerId: jest.Mock; isAtCustomerLimit: jest.Mock };
    let cloudTasks: { isConfigured: jest.Mock; enqueue: jest.Mock };
    let service: HistoryImportService;
    let knownSenders: Set<string>;

    beforeEach(() => {
        job = makeJob();
        knownSenders = new Set();
        repository = {
            findForJob: jest.fn(async () => job),
            findByAccount: jest.fn(async () => null),
            create: jest.fn(async (data: object) => ({
                id: 'imp-new',
                ...data,
            })),
            flush: jest.fn(async () => undefined),
            // Free slot by default; the job takes it and starts running.
            claimWorkspaceSlot: jest.fn(
                async (claimed: {
                    status: STATUS;
                    startedAt?: Date | null;
                }) => {
                    claimed.status = STATUS.RUNNING;
                    claimed.startedAt ??= new Date();
                    return true;
                }
            ),
        };
        adapter = {
            listHistoryConversations: jest.fn(async () => ['c1', 'c2']),
            fetchHistoryEvents: jest.fn(async (_a, convoId: string) => [
                event(`${convoId}-m1`, `psid-${convoId}`),
                event(`${convoId}-m2`, `psid-${convoId}`),
            ]),
        };
        processor = {
            process: jest.fn(async (e: { senderId: string }) => {
                knownSenders.add(e.senderId);
            }),
        };
        customers = {
            findCustomerId: jest.fn(async (_w, _p, sender: string) =>
                knownSenders.has(sender) ? `cust-${sender}` : null
            ),
            isAtCustomerLimit: jest.fn(async () => false),
        };
        cloudTasks = {
            isConfigured: jest.fn(() => true),
            enqueue: jest.fn(async () => undefined),
        };
        const registry = {
            has: jest.fn(() => true),
            get: jest.fn(() => adapter),
        };
        service = new HistoryImportService(
            {} as any,
            repository as any,
            registry as any,
            processor as any,
            customers as any,
            cloudTasks as any
        );
    });

    describe('start', () => {
        it('refuses a channel whose adapter cannot read history', async () => {
            adapter.listHistoryConversations = undefined as any;
            await expect(
                service.start(makeAccount() as any, 90)
            ).rejects.toMatchObject({
                response: { message: 'account.error.historyImportUnsupported' },
            });
        });

        it('refuses while an import of the channel is still going', async () => {
            repository.findByAccount.mockResolvedValue(
                makeJob({ status: STATUS.PAUSED })
            );
            await expect(
                service.start(makeAccount() as any, 90)
            ).rejects.toMatchObject({
                response: { message: 'account.error.historyImportInProgress' },
            });
        });

        it('refuses while an import of the channel is queued behind another', async () => {
            repository.findByAccount.mockResolvedValue(
                makeJob({ status: STATUS.QUEUED })
            );
            await expect(
                service.start(makeAccount() as any, 90)
            ).rejects.toMatchObject({
                response: { message: 'account.error.historyImportInProgress' },
            });
        });

        it('creates the import waiting for its first step and queues that step', async () => {
            const created = await service.start(makeAccount() as any, 30);

            expect(created).toMatchObject({
                status: STATUS.WAITING_AGENT,
                days: 30,
                done: 0,
            });
            const since = (created as any).since as Date;
            expect(Date.now() - since.getTime()).toBeCloseTo(
                30 * 24 * 60 * 60 * 1000,
                -4
            );
            expect(cloudTasks.enqueue).toHaveBeenCalledWith(
                HISTORY_IMPORT_QUEUE,
                ENUM_HISTORY_IMPORT_PROCESS.RUN_CHUNK,
                { historyImportId: 'imp-new' },
                {}
            );
        });

        it('marks the import failed when its first step cannot be queued', async () => {
            const created = makeJob({ status: STATUS.WAITING_AGENT });
            repository.create.mockResolvedValue(created);
            cloudTasks.enqueue.mockRejectedValueOnce(new Error('queue down'));

            await expect(
                service.start(makeAccount() as any, 90)
            ).rejects.toThrow('queue down');
            expect(created.status).toBe(STATUS.FAILED);
        });

        it('restarts a finished import from scratch', async () => {
            const old = makeJob({
                status: STATUS.DONE,
                done: 40,
                total: 40,
                conversationIds: ['x'],
            });
            repository.findByAccount.mockResolvedValue(old);

            const restarted = await service.start(makeAccount() as any, 90);

            expect(restarted).toBe(old);
            expect(old).toMatchObject({
                status: STATUS.WAITING_AGENT,
                done: 0,
                total: null,
                conversationIds: null,
            });
        });
    });

    describe('runChunk', () => {
        it('waits, and looks again in a minute, while the channel has no agent', async () => {
            job = makeJob({
                status: STATUS.WAITING_AGENT,
                account: makeAccount(false),
            });

            await service.runChunk('imp-1');

            expect(job.status).toBe(STATUS.WAITING_AGENT);
            expect(adapter.listHistoryConversations).not.toHaveBeenCalled();
            const [, , , options] = cloudTasks.enqueue.mock.calls[0];
            const delay = options.scheduleTime.getTime() - Date.now();
            expect(delay).toBeGreaterThan(50 * 1000);
            expect(delay).toBeLessThanOrEqual(60 * 1000);
        });

        it('gives up after three days without an agent, so it can be started again', async () => {
            job = makeJob({
                status: STATUS.WAITING_AGENT,
                account: makeAccount(false),
                createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
            });

            await service.runChunk('imp-1');

            expect(cloudTasks.enqueue).not.toHaveBeenCalled();
            expect(job.status).toBe(STATUS.FAILED);

            repository.findByAccount.mockResolvedValue(job);
            await expect(
                service.start(makeAccount() as any, 90)
            ).resolves.toMatchObject({ status: STATUS.WAITING_AGENT });
        });

        it('replays every message as history and counts what it added', async () => {
            await service.runChunk('imp-1');

            expect(job.total).toBe(2);
            expect(processor.process).toHaveBeenCalledTimes(4);
            expect(
                processor.process.mock.calls.every(([e]) => e.replayed === true)
            ).toBe(true);
            expect(job).toMatchObject({
                status: STATUS.DONE,
                done: 2,
                messages: 4,
                newCustomers: 2,
            });
            expect(job.finishedAt).toBeInstanceOf(Date);
            expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        });

        it('does not count a customer the shop already had', async () => {
            knownSenders.add('psid-c1');

            await service.runChunk('imp-1');

            expect(job.newCustomers).toBe(1);
        });

        it('imports one chunk per task and queues the next', async () => {
            const ids = Array.from(
                { length: HISTORY_IMPORT_CHUNK_SIZE + 3 },
                (_, i) => `c${i}`
            );
            adapter.listHistoryConversations.mockResolvedValue(ids);

            await service.runChunk('imp-1');

            expect(job.done).toBe(HISTORY_IMPORT_CHUNK_SIZE);
            expect(job.status).toBe(STATUS.RUNNING);
            expect(cloudTasks.enqueue).toHaveBeenCalledWith(
                HISTORY_IMPORT_QUEUE,
                ENUM_HISTORY_IMPORT_PROCESS.RUN_CHUNK,
                { historyImportId: 'imp-1' },
                {}
            );
        });

        it('stops at the plan limit before storing a new customer', async () => {
            knownSenders.add('psid-c1');
            customers.isAtCustomerLimit.mockResolvedValue(true);

            await service.runChunk('imp-1');

            // c1's customer already exists, so it is stored; c2's would be new.
            expect(processor.process).toHaveBeenCalledTimes(2);
            expect(job).toMatchObject({ status: STATUS.FULL, done: 1 });
        });

        it('pauses on a Graph rate limit and resumes later', async () => {
            adapter.fetchHistoryEvents.mockRejectedValueOnce(rateLimited());

            await service.runChunk('imp-1');

            expect(job.status).toBe(STATUS.PAUSED);
            expect(job.done).toBe(0);
            const [, , , options] = cloudTasks.enqueue.mock.calls[0];
            expect(options.scheduleTime.getTime()).toBeGreaterThan(
                Date.now() + 10 * 60 * 1000
            );
        });

        it('skips a conversation Graph will not read', async () => {
            adapter.fetchHistoryEvents.mockRejectedValueOnce(
                new HttpException(
                    {
                        upstreamStatus: 400,
                        platformError: { error: { code: 100 } },
                    },
                    HttpStatus.BAD_GATEWAY
                )
            );

            await service.runChunk('imp-1');

            expect(job).toMatchObject({
                status: STATUS.DONE,
                done: 2,
                messages: 2,
            });
        });

        it('gives up after repeated failures', async () => {
            adapter.listHistoryConversations.mockRejectedValue(
                new Error('token expired')
            );
            job = makeJob({ failures: HISTORY_IMPORT_MAX_FAILURES - 1 });

            await service.runChunk('imp-1');

            expect(job.status).toBe(STATUS.FAILED);
            expect(job.lastError).toBe('token expired');
            expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        });

        it('retries a failed step later', async () => {
            adapter.listHistoryConversations.mockRejectedValue(
                new Error('socket hang up')
            );

            await service.runChunk('imp-1');

            expect(job.failures).toBe(1);
            expect(cloudTasks.enqueue).toHaveBeenCalledTimes(1);
        });

        it('waits its turn when the workspace is already importing another channel', async () => {
            job = makeJob({ status: STATUS.WAITING_AGENT });
            repository.claimWorkspaceSlot.mockImplementation(
                async (queued: { status: STATUS }) => {
                    queued.status = STATUS.QUEUED;
                    return false;
                }
            );

            await service.runChunk('imp-1');

            expect(repository.claimWorkspaceSlot).toHaveBeenCalledWith(
                job,
                WORKSPACE
            );
            expect(job.status).toBe(STATUS.QUEUED);
            expect(adapter.listHistoryConversations).not.toHaveBeenCalled();
            const [queue, , , options] = cloudTasks.enqueue.mock.calls[0];
            expect(queue).toBe(HISTORY_IMPORT_QUEUE);
            const delay = options.scheduleTime.getTime() - Date.now();
            expect(delay).toBeGreaterThan(
                HISTORY_IMPORT_QUEUED_POLL_MS - 10_000
            );
            expect(delay).toBeLessThanOrEqual(HISTORY_IMPORT_QUEUED_POLL_MS);
        });

        it('keeps waiting its turn without ever giving up', async () => {
            job = makeJob({
                status: STATUS.QUEUED,
                createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
            });
            repository.claimWorkspaceSlot.mockResolvedValue(false);

            await service.runChunk('imp-1');

            expect(job.status).not.toBe(STATUS.FAILED);
            expect(cloudTasks.enqueue).toHaveBeenCalledTimes(1);
        });

        it('starts a queued import once the workspace slot is free', async () => {
            job = makeJob({ status: STATUS.QUEUED });

            await service.runChunk('imp-1');

            expect(repository.claimWorkspaceSlot).toHaveBeenCalledWith(
                job,
                WORKSPACE
            );
            expect(adapter.listHistoryConversations).toHaveBeenCalled();
            expect(job.startedAt).toBeInstanceOf(Date);
        });

        it('asks for the slot on every chunk, so a late task cannot run beside another import', async () => {
            // RUNNING, but another channel took the slot after the stale window.
            repository.claimWorkspaceSlot.mockImplementation(
                async (late: { status: STATUS }) => {
                    late.status = STATUS.QUEUED;
                    return false;
                }
            );

            await service.runChunk('imp-1');

            expect(repository.claimWorkspaceSlot).toHaveBeenCalledWith(
                job,
                WORKSPACE
            );
            expect(job.status).toBe(STATUS.QUEUED);
            expect(adapter.listHistoryConversations).not.toHaveBeenCalled();
        });

        it('resumes a paused import through its slot', async () => {
            job = makeJob({ status: STATUS.PAUSED });
            adapter.listHistoryConversations.mockResolvedValue(
                Array.from(
                    { length: HISTORY_IMPORT_CHUNK_SIZE + 3 },
                    (_, i) => `c${i}`
                )
            );

            await service.runChunk('imp-1');

            expect(repository.claimWorkspaceSlot).toHaveBeenCalledWith(
                job,
                WORKSPACE
            );
            expect(job.status).toBe(STATUS.RUNNING);
            expect(job.done).toBe(HISTORY_IMPORT_CHUNK_SIZE);
        });

        it('queues a paused import whose slot another channel has taken', async () => {
            job = makeJob({ status: STATUS.PAUSED });
            repository.claimWorkspaceSlot.mockImplementation(
                async (late: { status: STATUS }) => {
                    late.status = STATUS.QUEUED;
                    return false;
                }
            );

            await service.runChunk('imp-1');

            expect(job.status).toBe(STATUS.QUEUED);
            expect(adapter.listHistoryConversations).not.toHaveBeenCalled();
        });

        it('goes back to waiting for an agent when the agent is removed while queued', async () => {
            job = makeJob({
                status: STATUS.QUEUED,
                account: makeAccount(false),
            });

            await service.runChunk('imp-1');

            expect(job.status).toBe(STATUS.WAITING_AGENT);
            expect(repository.claimWorkspaceSlot).not.toHaveBeenCalled();
        });

        it('does nothing for an import that already ended', async () => {
            job = makeJob({ status: STATUS.FULL });

            await service.runChunk('imp-1');

            expect(adapter.listHistoryConversations).not.toHaveBeenCalled();
            expect(cloudTasks.enqueue).not.toHaveBeenCalled();
        });
    });
});
