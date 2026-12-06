import { Test, TestingModule } from '@nestjs/testing';
import { EntityManager } from '@mikro-orm/postgresql';
import { ClsService } from 'nestjs-cls';
import { UserAdminController } from '@app/modules/user/controllers/user.admin.controller';
import { PaginationService } from '@app/common/pagination/services/pagination.service';
import { DatabaseService } from '@app/common/database/services/database.service';
import { HelperArrayService } from '@app/common/helper/services/helper.array.service';
import { RoleService } from '@app/modules/role/services/role.service';
import { AuthService } from '@app/modules/auth/services/auth.service';
import { ImpersonationService } from '@app/modules/auth/services/impersonation.service';
import { SessionService } from '@app/modules/session/services/session.service';
import { UserService } from '@app/modules/user/services/user.service';
import { CountryService } from '@app/modules/country/services/country.service';
import { PasswordHistoryService } from '@app/modules/password-history/services/password-history.service';
import { ActivityService } from '@app/modules/activity/services/activity.service';
import { VerificationService } from '@app/modules/verification/services/verification.service';
import { CloudTasksQueueClient } from '@app/worker/cloud-tasks-queue.client';
import { ENUM_SEND_EMAIL_PROCESS } from '@app/modules/email/enums/email.enum';
import { ENUM_POLICY_ROLE_TYPE } from '@app/modules/policy/enums/policy.enum';
import { ENUM_USER_STATUS } from '@app/modules/user/enums/user.enum';

describe('UserAdminController batch actions', () => {
    let controller: UserAdminController;

    const enqueue = jest.fn();
    const findOneById = jest.fn();
    const updateStatus = jest.fn();
    const updateVerificationEmail = jest.fn();
    const inactiveEmailManyByUser = jest.fn();
    const createByAdmin = jest.fn();
    const transactional = jest.fn((cb: any) => cb({}));

    const users: Record<string, any> = {};
    const admin = {
        user: 'admin-1',
        type: ENUM_POLICY_ROLE_TYPE.ADMIN,
    } as any;

    beforeEach(async () => {
        jest.clearAllMocks();
        Object.keys(users).forEach(id => delete users[id]);
        findOneById.mockImplementation(async (id: string) => users[id]);
        // Like UserService.updateStatus: the entity is changed in place.
        updateStatus.mockImplementation(async (user: any, { status }: any) => {
            user.status = status;
        });

        const module: TestingModule = await Test.createTestingModule({
            controllers: [UserAdminController],
            providers: [
                { provide: EntityManager, useValue: { transactional } },
                { provide: CloudTasksQueueClient, useValue: { enqueue } },
                { provide: PaginationService, useValue: {} },
                { provide: ClsService, useValue: {} },
                { provide: DatabaseService, useValue: {} },
                { provide: HelperArrayService, useValue: {} },
                { provide: RoleService, useValue: {} },
                { provide: AuthService, useValue: {} },
                { provide: ImpersonationService, useValue: {} },
                { provide: SessionService, useValue: {} },
                {
                    provide: UserService,
                    useValue: {
                        findOneById,
                        updateStatus,
                        updateVerificationEmail,
                    },
                },
                { provide: CountryService, useValue: {} },
                { provide: PasswordHistoryService, useValue: {} },
                { provide: ActivityService, useValue: { createByAdmin } },
                {
                    provide: VerificationService,
                    useValue: { inactiveEmailManyByUser },
                },
            ],
        }).compile();

        controller = module.get(UserAdminController);
    });

    const addUser = (id: string, extra: Record<string, any> = {}) => {
        users[id] = {
            id,
            email: `${id}@x.com`,
            name: id,
            status: ENUM_USER_STATUS.ACTIVE,
            verification: { email: false },
            ...extra,
        };
        return users[id];
    };

    describe('batchVerifyEmail', () => {
        it('verifies every unverified user and reports the rest', async () => {
            const u1 = addUser('u1');
            addUser('u2', { verification: { email: true } });

            const result = await controller.batchVerifyEmail(
                { ids: ['u1', 'u2', 'missing', 'admin-1'] },
                admin
            );

            expect(updateVerificationEmail).toHaveBeenCalledTimes(1);
            expect(updateVerificationEmail).toHaveBeenCalledWith(u1, {
                em: {},
            });
            expect(inactiveEmailManyByUser).toHaveBeenCalledWith('u1', {
                em: {},
            });
            expect(createByAdmin).toHaveBeenCalledTimes(1);
            expect(result.data).toEqual({
                succeeded: ['u1', 'u2'],
                failed: [
                    { id: 'missing', reason: 'user.error.notFound' },
                    { id: 'admin-1', reason: 'user.error.notSelf' },
                ],
            });
        });
    });

    describe('batchStatus', () => {
        it('blocks each user, logs it and sends the banned email', async () => {
            addUser('u1');
            addUser('u2', { status: ENUM_USER_STATUS.INACTIVE });

            const result = await controller.batchStatus(
                { ids: ['u1', 'u2'], status: ENUM_USER_STATUS.BLOCKED },
                admin
            );

            expect(updateStatus).toHaveBeenCalledTimes(2);
            expect(createByAdmin).toHaveBeenCalledTimes(2);
            expect(createByAdmin.mock.calls[1][2].metadata).toEqual({
                old: { status: ENUM_USER_STATUS.INACTIVE },
                new: { status: ENUM_USER_STATUS.BLOCKED },
            });
            expect(enqueue).toHaveBeenCalledTimes(2);
            expect(enqueue).toHaveBeenCalledWith(
                'email',
                ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BANNED,
                expect.objectContaining({
                    send: { email: 'u1@x.com', name: 'u1' },
                }),
                expect.anything()
            );
            expect(result.data).toEqual({
                succeeded: ['u1', 'u2'],
                failed: [],
            });
        });

        it('skips users already blocked, without touching them', async () => {
            addUser('u1', { status: ENUM_USER_STATUS.BLOCKED });

            const result = await controller.batchStatus(
                { ids: ['u1'], status: ENUM_USER_STATUS.BLOCKED },
                admin
            );

            expect(updateStatus).not.toHaveBeenCalled();
            expect(enqueue).not.toHaveBeenCalled();
            expect(result.data).toEqual({
                succeeded: [],
                failed: [{ id: 'u1', reason: 'user.error.statusInvalid' }],
            });
        });

        it('lets a super admin include themselves, like the single route', async () => {
            addUser('admin-1');

            const result = await controller.batchStatus(
                { ids: ['admin-1'], status: ENUM_USER_STATUS.INACTIVE },
                { ...admin, type: ENUM_POLICY_ROLE_TYPE.SUPER_ADMIN }
            );

            expect(result.data.succeeded).toEqual(['admin-1']);
        });
    });
});
