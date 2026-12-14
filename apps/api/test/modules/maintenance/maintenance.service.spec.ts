import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ENUM_MAINTENANCE_SCRIPT } from 'src/modules/maintenance/enums/maintenance.enum';
import { ENUM_MAINTENANCE_STATUS_CODE_ERROR } from 'src/modules/maintenance/enums/maintenance.status-code.enum';
import { MaintenanceService } from 'src/modules/maintenance/services/maintenance.service';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { redisFailover } from '../../helpers/redis-failover.helper';

describe('MaintenanceService', () => {
    const admin = { id: 'u1', name: 'Jaden' } as any;
    let webhook: { key: string; supportsDryRun: boolean; run: jest.Mock };
    let tokens: { key: string; supportsDryRun: boolean; run: jest.Mock };
    let activityService: {
        createByUser: jest.Mock;
        findAll: jest.Mock;
        getTotal: jest.Mock;
    };
    let redisClient: { set: jest.Mock; del: jest.Mock };

    const build = (redisAvailable = true) =>
        new MaintenanceService(
            [webhook, tokens] as any,
            activityService as any,
            { client: redisClient } as any,
            redisFailover(redisAvailable)
        );

    beforeEach(() => {
        webhook = {
            key: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
            supportsDryRun: false,
            run: jest.fn().mockResolvedValue({ subscribed: 3, failed: 0 }),
        };
        tokens = {
            key: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
            supportsDryRun: true,
            run: jest.fn().mockResolvedValue({ legacy: 1 }),
        };
        activityService = {
            createByUser: jest.fn(async (_user, data) => ({
                ...data,
                createdAt: new Date('2026-12-01T16:00:00.000Z'),
                by: admin,
            })),
            findAll: jest.fn().mockResolvedValue([]),
            getTotal: jest.fn().mockResolvedValue(0),
        };
        redisClient = {
            set: jest.fn().mockResolvedValue('OK'),
            del: jest.fn().mockResolvedValue(1),
        };
    });

    describe('scripts added by an overlay', () => {
        it('lists, runs and pages a script whose key is not in the core enum', async () => {
            const extra = {
                key: 'waitlist-resend-contacts',
                supportsDryRun: false,
                run: jest.fn().mockResolvedValue({ sent: 2 }),
            };
            const service = new MaintenanceService(
                [webhook, tokens, extra] as any,
                activityService as any,
                { client: redisClient } as any,
                redisFailover(true)
            );

            const list = await service.list();
            expect(list.map(script => script.key)).toContain(
                'waitlist-resend-contacts'
            );
            await expect(
                service.run('waitlist-resend-contacts', false, admin)
            ).resolves.toMatchObject({ counts: { sent: 2 } });
            await expect(
                service.listRuns('waitlist-resend-contacts', {})
            ).resolves.toEqual({ runs: [], total: 0 });
        });

        it('answers 404 for a key no script has', async () => {
            const notFound = {
                response: {
                    statusCode: ENUM_MAINTENANCE_STATUS_CODE_ERROR.NOT_FOUND,
                    message: 'maintenance.error.notFound',
                },
            };
            await expect(
                build().run('nope', false, admin)
            ).rejects.toBeInstanceOf(NotFoundException);
            await expect(
                build().run('nope', false, admin)
            ).rejects.toMatchObject(notFound);
            await expect(build().listRuns('nope', {})).rejects.toMatchObject(
                notFound
            );
        });
    });

    describe('run', () => {
        it('runs the script, logs the run as an activity and returns its counts', async () => {
            const result = await build().run(
                ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                true,
                admin
            );

            expect(tokens.run).toHaveBeenCalledWith(true);
            expect(activityService.createByUser).toHaveBeenCalledWith(admin, {
                action: ENUM_ACTIVITY_ACTION.MANAGE,
                subject: ENUM_POLICY_SUBJECT.UTILITIES,
                metadata: {
                    script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                    dryRun: true,
                    counts: { legacy: 1 },
                },
            });
            expect(result).toMatchObject({
                script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                dryRun: true,
                counts: { legacy: 1 },
                ranBy: { id: 'u1', name: 'Jaden' },
            });
        });

        it('rejects a dry run on a script that cannot do one', async () => {
            await expect(
                build().run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    true,
                    admin
                )
            ).rejects.toBeInstanceOf(BadRequestException);
            expect(webhook.run).not.toHaveBeenCalled();
        });

        it('refuses to start while the same script is still running', async () => {
            redisClient.set.mockResolvedValue(null);

            await expect(
                build().run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    false,
                    admin
                )
            ).rejects.toBeInstanceOf(ConflictException);
            expect(webhook.run).not.toHaveBeenCalled();
            expect(redisClient.del).not.toHaveBeenCalled();
        });

        it('takes the lock with an expiry and frees it after the run', async () => {
            await build().run(
                ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                false,
                admin
            );

            expect(redisClient.set).toHaveBeenCalledWith(
                'maintenance:lock:account-webhook-resubscribe',
                'u1',
                'EX',
                expect.any(Number),
                'NX'
            );
            expect(redisClient.del).toHaveBeenCalledWith(
                'maintenance:lock:account-webhook-resubscribe'
            );
        });

        it('logs a failed run with its error, frees the lock and rethrows', async () => {
            webhook.run.mockRejectedValue(new Error('Graph API down'));

            await expect(
                build().run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    false,
                    admin
                )
            ).rejects.toThrow('Graph API down');
            expect(activityService.createByUser).toHaveBeenCalledWith(
                admin,
                expect.objectContaining({
                    metadata: {
                        script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                        dryRun: false,
                        error: 'Graph API down',
                    },
                })
            );
            expect(redisClient.del).toHaveBeenCalled();
        });

        it('keeps the script error when freeing the lock fails', async () => {
            webhook.run.mockRejectedValue(new Error('Graph API down'));
            redisClient.del.mockRejectedValue(new Error('Redis gone'));

            await expect(
                build().run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    false,
                    admin
                )
            ).rejects.toThrow('Graph API down');
        });

        it('still returns a finished run when freeing the lock fails', async () => {
            redisClient.del.mockRejectedValue(new Error('Redis gone'));

            await expect(
                build().run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    false,
                    admin
                )
            ).resolves.toMatchObject({ counts: { subscribed: 3, failed: 0 } });
        });

        it('falls back to the in-memory lock when Redis errors', async () => {
            redisClient.set.mockRejectedValue(new Error('Redis gone'));

            await expect(
                build().run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    false,
                    admin
                )
            ).resolves.toMatchObject({ counts: { subscribed: 3, failed: 0 } });
            expect(webhook.run).toHaveBeenCalled();
        });

        it('locks in memory while Redis is failing', async () => {
            const service = build(false);
            let finish: (v: unknown) => void = () => undefined;
            webhook.run.mockReturnValue(new Promise(r => (finish = r)));

            const first = service.run(
                ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                false,
                admin
            );
            await expect(
                service.run(
                    ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    false,
                    admin
                )
            ).rejects.toBeInstanceOf(ConflictException);

            finish({ subscribed: 1, failed: 0 });
            await first;
            expect(redisClient.set).not.toHaveBeenCalled();
        });
    });

    describe('list', () => {
        it('lists every script with its newest run', async () => {
            activityService.findAll.mockResolvedValue([
                {
                    createdAt: new Date('2026-12-01T16:00:00.000Z'),
                    by: admin,
                    metadata: {
                        script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                        dryRun: false,
                        counts: { legacy: 2 },
                    },
                },
                {
                    createdAt: new Date('2026-11-30T16:00:00.000Z'),
                    by: admin,
                    metadata: {
                        script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                        dryRun: true,
                        counts: { legacy: 2 },
                    },
                },
            ]);

            const list = await build().list();

            expect(list).toEqual([
                expect.objectContaining({
                    key: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_WEBHOOK_RESUBSCRIBE,
                    supportsDryRun: false,
                    lastRun: undefined,
                }),
                expect.objectContaining({
                    key: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                    supportsDryRun: true,
                    lastRun: expect.objectContaining({
                        dryRun: false,
                        ranAt: new Date('2026-12-01T16:00:00.000Z'),
                    }),
                }),
            ]);
            expect(activityService.findAll).toHaveBeenCalledWith(
                {
                    action: ENUM_ACTIVITY_ACTION.MANAGE,
                    subject: ENUM_POLICY_SUBJECT.UTILITIES,
                },
                expect.objectContaining({ order: { createdAt: 'DESC' } })
            );
        });
    });

    describe('listRuns', () => {
        it("pages through one script's runs, newest first, with the total", async () => {
            activityService.findAll.mockResolvedValue([
                {
                    createdAt: new Date('2026-12-02T03:41:00.000Z'),
                    by: admin,
                    metadata: {
                        script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                        dryRun: false,
                        counts: { legacy: 3 },
                    },
                },
                {
                    createdAt: new Date('2026-12-02T03:30:00.000Z'),
                    by: admin,
                    metadata: {
                        script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                        dryRun: false,
                        error: 'OAUTH_TOKEN_ENCRYPT_KEY is not set.',
                    },
                },
            ]);
            activityService.getTotal.mockResolvedValue(12);
            const options = {
                paging: { limit: 2, offset: 0 },
                order: { createdAt: 'DESC' },
            } as any;

            const page = await build().listRuns(
                ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                options
            );

            const find = {
                action: ENUM_ACTIVITY_ACTION.MANAGE,
                subject: ENUM_POLICY_SUBJECT.UTILITIES,
                metadata: {
                    script: ENUM_MAINTENANCE_SCRIPT.ACCOUNT_TOKEN_REENCRYPT,
                },
            };
            expect(activityService.findAll).toHaveBeenCalledWith(find, options);
            expect(activityService.getTotal).toHaveBeenCalledWith(find);
            expect(page.total).toBe(12);
            expect(page.runs).toEqual([
                expect.objectContaining({
                    counts: { legacy: 3 },
                    ranAt: new Date('2026-12-02T03:41:00.000Z'),
                    ranBy: expect.objectContaining({ name: 'Jaden' }),
                }),
                expect.objectContaining({
                    error: 'OAUTH_TOKEN_ENCRYPT_KEY is not set.',
                }),
            ]);
        });
    });
});
