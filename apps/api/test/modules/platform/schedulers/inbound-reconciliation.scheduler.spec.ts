import { MikroORM } from '@mikro-orm/core';
import { Test, TestingModule } from '@nestjs/testing';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { PlatformWebhookEvent } from '@app/modules/platform/interfaces/platform-adapter.interface';
import { InboundInboxService } from '@app/modules/platform/services/inbound-inbox.service';
import { PlatformAdapterRegistry } from '@app/modules/platform/services/platform-adapter.registry';
import { InboundReconciliationScheduler } from '@app/modules/platform/schedulers/inbound-reconciliation.scheduler';
import { ENUM_INBOUND_DROP } from '@app/modules/platform/constants/inbound-drop.constant';
import { InboundDropReporterService } from '@app/modules/platform/services/inbound-drop-reporter.service';
import { InboundReconcileStateService } from '@app/modules/platform/services/inbound-reconcile-state.service';

const drops = { report: jest.fn() };

const makeAccount = (type = ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE): AccountEntity =>
    ({ id: 'acct-1', type }) as AccountEntity;

const makeEvent = (): PlatformWebhookEvent => ({
    kind: 'message',
    accountKey: 'page-id',
    senderId: 'user-psid',
    recipientId: 'page-id',
    externalMessageId: 'msg-1',
    text: 'hello',
    timestamp: new Date(),
    raw: {},
});

// instanceof MikroORM so @ContextualCron's @CreateRequestContext() context resolver accepts it.
const mockEm = { name: 'default', fork: jest.fn(() => ({ name: 'default' })) };
const mockOrm = Object.assign(Object.create(MikroORM.prototype), {
    em: mockEm,
});

describe('InboundReconciliationScheduler', () => {
    let scheduler: InboundReconciliationScheduler;
    let accountRepository: jest.Mocked<
        Pick<AccountRepository, 'findAllActiveWithAgent'>
    >;
    let registry: jest.Mocked<Pick<PlatformAdapterRegistry, 'has' | 'get'>>;
    let inbox: jest.Mocked<Pick<InboundInboxService, 'accept'>>;
    let state: jest.Mocked<
        Pick<
            InboundReconcileStateService,
            'claimSweep' | 'lastSweptAt' | 'markSwept'
        >
    >;

    beforeEach(async () => {
        accountRepository = { findAllActiveWithAgent: jest.fn() };
        registry = { has: jest.fn(), get: jest.fn() };
        inbox = { accept: jest.fn() };
        state = {
            claimSweep: jest.fn().mockResolvedValue(true),
            lastSweptAt: jest.fn().mockResolvedValue(undefined),
            markSwept: jest.fn().mockResolvedValue(undefined),
        };

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                InboundReconciliationScheduler,
                { provide: AccountRepository, useValue: accountRepository },
                { provide: PlatformAdapterRegistry, useValue: registry },
                { provide: InboundInboxService, useValue: inbox },
                { provide: InboundDropReporterService, useValue: drops },
                { provide: InboundReconcileStateService, useValue: state },
                { provide: MikroORM, useValue: mockOrm },
            ],
        }).compile();

        scheduler = module.get(InboundReconciliationScheduler);
    });

    it('calls inbox.accept for each reconciled event', async () => {
        const account = makeAccount();
        const event = makeEvent();
        accountRepository.findAllActiveWithAgent.mockResolvedValue([account]);
        registry.has.mockReturnValue(true);
        registry.get.mockReturnValue({
            reconcile: jest.fn().mockResolvedValue([event]),
        } as any);
        inbox.accept.mockResolvedValue('accepted');

        await scheduler.handleReconcile();

        expect(inbox.accept).toHaveBeenCalledTimes(1);
        expect(inbox.accept).toHaveBeenCalledWith(
            ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            { ...event, replayed: true }
        );
    });

    it('marks every reconciled event as replayed history, so it is stored but never answered', async () => {
        accountRepository.findAllActiveWithAgent.mockResolvedValue([
            makeAccount(),
        ]);
        registry.has.mockReturnValue(true);
        registry.get.mockReturnValue({
            reconcile: jest.fn().mockResolvedValue([
                makeEvent(),
                {
                    ...makeEvent(),
                    kind: 'echo',
                    externalMessageId: 'msg-2',
                },
            ]),
        } as any);
        inbox.accept.mockResolvedValue('accepted');

        await scheduler.handleReconcile();

        for (const [, event] of inbox.accept.mock.calls) {
            expect(event.replayed).toBe(true);
        }
    });

    it('passes a lookback date ~25h in the past to reconcile', async () => {
        const account = makeAccount();
        const reconcile = jest.fn().mockResolvedValue([]);
        accountRepository.findAllActiveWithAgent.mockResolvedValue([account]);
        registry.has.mockReturnValue(true);
        registry.get.mockReturnValue({ reconcile } as any);

        const before = Date.now();
        await scheduler.handleReconcile();
        const after = Date.now();

        const lookback: Date = reconcile.mock.calls[0][1];
        const ageMs = before - lookback.getTime();
        expect(ageMs).toBeGreaterThanOrEqual(25 * 60 * 60 * 1000 - 100);
        expect(ageMs).toBeLessThanOrEqual(
            after - before + 25 * 60 * 60 * 1000 + 100
        );
    });

    it('skips account when adapter has no reconcile method', async () => {
        accountRepository.findAllActiveWithAgent.mockResolvedValue([
            makeAccount(),
        ]);
        registry.has.mockReturnValue(true);
        registry.get.mockReturnValue({} as any);

        await scheduler.handleReconcile();

        expect(inbox.accept).not.toHaveBeenCalled();
    });

    it('skips account not in registry', async () => {
        accountRepository.findAllActiveWithAgent.mockResolvedValue([
            makeAccount(),
        ]);
        registry.has.mockReturnValue(false);

        await scheduler.handleReconcile();

        expect(registry.get).not.toHaveBeenCalled();
        expect(inbox.accept).not.toHaveBeenCalled();
    });

    it('continues sweep when adapter.reconcile throws', async () => {
        const account = makeAccount();
        accountRepository.findAllActiveWithAgent.mockResolvedValue([account]);
        registry.has.mockReturnValue(true);
        registry.get.mockReturnValue({
            reconcile: jest.fn().mockRejectedValue(new Error('API down')),
        } as any);

        await expect(scheduler.handleReconcile()).resolves.not.toThrow();
        expect(inbox.accept).not.toHaveBeenCalled();
    });

    it('continues when inbox.accept throws for one event', async () => {
        const account = makeAccount();
        const events = [
            makeEvent(),
            { ...makeEvent(), externalMessageId: 'msg-2' },
        ];
        accountRepository.findAllActiveWithAgent.mockResolvedValue([account]);
        registry.has.mockReturnValue(true);
        registry.get.mockReturnValue({
            reconcile: jest.fn().mockResolvedValue(events),
        } as any);
        inbox.accept
            .mockRejectedValueOnce(new Error('Redis down'))
            .mockResolvedValueOnce('accepted');

        await expect(scheduler.handleReconcile()).resolves.not.toThrow();
        expect(inbox.accept).toHaveBeenCalledTimes(2);
    });

    describe('webhook missed', () => {
        const hour = 60 * 60 * 1000;
        const linkedAt = new Date(Date.now() - 48 * hour);
        const oldMessage = (
            id: string,
            kind: PlatformWebhookEvent['kind'] = 'message'
        ): PlatformWebhookEvent => ({
            ...makeEvent(),
            kind,
            externalMessageId: id,
            timestamp: new Date(Date.now() - hour),
        });

        function sweep(events: PlatformWebhookEvent[]) {
            accountRepository.findAllActiveWithAgent.mockResolvedValue([
                {
                    ...makeAccount(),
                    createdAt: linkedAt,
                    workspace: { id: 'ws-1' },
                } as unknown as AccountEntity,
            ]);
            registry.has.mockReturnValue(true);
            registry.get.mockReturnValue({
                reconcile: jest.fn().mockResolvedValue(events),
            } as any);
            return scheduler.handleReconcile();
        }

        beforeEach(() => drops.report.mockClear());

        it('reports customer messages the webhook never delivered, once per page', async () => {
            inbox.accept.mockResolvedValue('accepted');

            await sweep([oldMessage('m_1'), oldMessage('m_2')]);

            expect(drops.report).toHaveBeenCalledTimes(1);
            expect(drops.report).toHaveBeenCalledWith(
                expect.objectContaining({
                    reason: ENUM_INBOUND_DROP.WEBHOOK_MISSED,
                    platform: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                    accountId: 'acct-1',
                    workspaceId: 'ws-1',
                    detail: '2 messages',
                })
            );
        });

        it('reports a reconciled message that fails to enqueue', async () => {
            inbox.accept.mockRejectedValue(new Error('Cloud Tasks down'));

            await sweep([oldMessage('m_1')]);

            expect(drops.report).toHaveBeenCalledWith(
                expect.objectContaining({
                    reason: ENUM_INBOUND_DROP.ENQUEUE_FAILED,
                    level: 'error',
                    accountId: 'acct-1',
                    externalMessageId: 'm_1',
                    detail: 'Cloud Tasks down',
                })
            );
        });

        it('does not report messages the webhook already delivered', async () => {
            inbox.accept.mockResolvedValue('duplicate');

            await sweep([oldMessage('m_1')]);

            expect(drops.report).not.toHaveBeenCalled();
        });

        it('ignores page-sent messages, ones still on their way, and ones from before the page was linked', async () => {
            inbox.accept.mockResolvedValue('accepted');

            await sweep([
                oldMessage('m_echo', 'echo'),
                { ...oldMessage('m_new'), timestamp: new Date() },
                {
                    ...oldMessage('m_before'),
                    timestamp: new Date(linkedAt.getTime() - hour),
                },
            ]);

            expect(drops.report).not.toHaveBeenCalled();
        });
    });
    describe('incremental sweep', () => {
        const minute = 60 * 1000;
        const hour = 60 * minute;

        function withReconcile(events: PlatformWebhookEvent[] = []) {
            const reconcile = jest.fn().mockResolvedValue(events);
            accountRepository.findAllActiveWithAgent.mockResolvedValue([
                makeAccount(),
            ]);
            registry.has.mockReturnValue(true);
            registry.get.mockReturnValue({ reconcile } as any);
            inbox.accept.mockResolvedValue('duplicate');
            return reconcile;
        }

        it('does nothing when another instance already runs this hour', async () => {
            const reconcile = withReconcile();
            state.claimSweep.mockResolvedValue(false);

            await scheduler.handleReconcile();

            expect(
                accountRepository.findAllActiveWithAgent
            ).not.toHaveBeenCalled();
            expect(reconcile).not.toHaveBeenCalled();
        });

        it('looks back only to the last sweep, with a 10 minute overlap', async () => {
            const reconcile = withReconcile();
            const lastSweep = new Date(Date.now() - hour);
            state.lastSweptAt.mockResolvedValue(lastSweep);

            await scheduler.handleReconcile();

            expect(state.lastSweptAt).toHaveBeenCalledWith('acct-1');
            const lookback: Date = reconcile.mock.calls[0][1];
            expect(lookback.getTime()).toBe(lastSweep.getTime() - 10 * minute);
        });

        it('never looks back further than 25h', async () => {
            const reconcile = withReconcile();
            state.lastSweptAt.mockResolvedValue(
                new Date(Date.now() - 48 * hour)
            );

            const before = Date.now();
            await scheduler.handleReconcile();

            const lookback: Date = reconcile.mock.calls[0][1];
            expect(before - lookback.getTime()).toBeLessThanOrEqual(
                25 * hour + 100
            );
        });

        it('drops events older than the lookback even if the platform returns them', async () => {
            withReconcile([
                {
                    ...makeEvent(),
                    externalMessageId: 'm_old',
                    timestamp: new Date(Date.now() - 3 * hour),
                },
                {
                    ...makeEvent(),
                    externalMessageId: 'm_new',
                    timestamp: new Date(),
                },
            ]);
            state.lastSweptAt.mockResolvedValue(new Date(Date.now() - hour));

            await scheduler.handleReconcile();

            expect(inbox.accept).toHaveBeenCalledTimes(1);
            expect(inbox.accept).toHaveBeenCalledWith(
                ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                expect.objectContaining({ externalMessageId: 'm_new' })
            );
        });

        it('records the sweep start for each account it reconciled', async () => {
            withReconcile();

            const before = Date.now();
            await scheduler.handleReconcile();

            expect(state.markSwept).toHaveBeenCalledWith(
                'acct-1',
                expect.any(Date)
            );
            const at: Date = state.markSwept.mock.calls[0][1];
            expect(at.getTime()).toBeGreaterThanOrEqual(before);
        });

        it('keeps the old watermark when reconcile fails, so the next sweep retries the gap', async () => {
            accountRepository.findAllActiveWithAgent.mockResolvedValue([
                makeAccount(),
            ]);
            registry.has.mockReturnValue(true);
            registry.get.mockReturnValue({
                reconcile: jest.fn().mockRejectedValue(new Error('Graph 500')),
            } as any);

            await scheduler.handleReconcile();

            expect(state.markSwept).not.toHaveBeenCalled();
        });
    });
});
