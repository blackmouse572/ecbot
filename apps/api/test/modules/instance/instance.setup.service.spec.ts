import { ForbiddenException } from '@nestjs/common';
import { isEnterpriseEdition } from 'src/app/enterprise.loader';
import { ENUM_INSTANCE_STATUS_CODE_ERROR } from 'src/modules/instance/enums/instance.status-code.enum';
import { InstanceSetupService } from 'src/modules/instance/services/instance.setup.service';

jest.mock('src/app/enterprise.loader', () => ({
    isEnterpriseEdition: jest.fn(() => false),
}));

describe('InstanceSetupService', () => {
    const dto = {
        name: 'Lan Nguyen',
        email: 'Lan@Example.vn',
        password: 'Abcdef12!',
        signUpOpen: false,
    };
    const user = { id: 'u1', email: 'lan@example.vn' };

    let users: number;
    let session: Record<string, jest.Mock>;
    let deps: Record<string, Record<string, jest.Mock>>;

    const build = () =>
        new InstanceSetupService(
            { fork: jest.fn(() => session) } as any,
            deps.authService as any,
            deps.userService as any,
            deps.roleService as any,
            deps.countryService as any,
            deps.verificationService as any,
            deps.passwordHistoryService as any,
            deps.activityService as any,
            deps.systemSettingRepository as any
        );

    beforeEach(() => {
        (isEnterpriseEdition as jest.Mock).mockReturnValue(false);
        users = 0;
        session = {
            begin: jest.fn(),
            commit: jest.fn(),
            rollback: jest.fn(),
            execute: jest.fn(),
        };
        deps = {
            authService: { createPassword: jest.fn(async () => 'hash') },
            userService: {
                getTotal: jest.fn(async () => users),
                signUp: jest.fn(async () => user),
                updateVerificationEmail: jest.fn(),
            },
            roleService: {
                findOneByName: jest.fn(async () => ({ id: 'role-super' })),
            },
            countryService: {
                findOneByAlpha2: jest.fn(async () => ({ id: 'country-vn' })),
            },
            verificationService: {
                createEmailByUser: jest.fn(async () => ({ id: 'v1' })),
                verify: jest.fn(),
            },
            passwordHistoryService: { createByAdmin: jest.fn() },
            activityService: { createByAdmin: jest.fn() },
            systemSettingRepository: { create: jest.fn() },
        };
    });

    it('creates a verified superadmin and saves the sign-up switch', async () => {
        await build().setup(dto);

        expect(session.execute).toHaveBeenCalledWith(
            'select pg_advisory_xact_lock(hashtext(?))',
            ['instance-setup']
        );
        expect(deps.roleService.findOneByName).toHaveBeenCalledWith(
            'superadmin'
        );
        expect(deps.userService.signUp).toHaveBeenCalledWith(
            'role-super',
            {
                email: 'lan@example.vn',
                name: 'Lan Nguyen',
                country: 'country-vn',
                password: 'Abcdef12!',
            },
            'hash',
            { em: session }
        );
        expect(deps.verificationService.verify).toHaveBeenCalledWith(
            { id: 'v1' },
            { em: session }
        );
        expect(deps.userService.updateVerificationEmail).toHaveBeenCalledWith(
            user,
            { em: session }
        );
        expect(deps.systemSettingRepository.create).toHaveBeenCalledWith(
            {
                key: 'SIGN_UP_OPEN',
                value: false,
                createdBy: 'u1',
                updatedBy: 'u1',
            },
            { em: session }
        );
        expect(session.commit).toHaveBeenCalled();
    });

    it('refuses once an account exists, without creating anything', async () => {
        users = 1;

        const error = await build()
            .setup(dto)
            .catch(e => e);

        expect(error).toBeInstanceOf(ForbiddenException);
        expect(error.getResponse()).toMatchObject({
            statusCode: ENUM_INSTANCE_STATUS_CODE_ERROR.SETUP_DONE,
        });
        expect(deps.userService.signUp).not.toHaveBeenCalled();
        expect(session.rollback).toHaveBeenCalled();
        expect(session.commit).not.toHaveBeenCalled();
    });

    it('refuses on the hosted edition', async () => {
        (isEnterpriseEdition as jest.Mock).mockReturnValue(true);

        await expect(build().setup(dto)).rejects.toBeInstanceOf(
            ForbiddenException
        );
        expect(session.begin).not.toHaveBeenCalled();
    });

    it('rolls back when a step fails', async () => {
        deps.userService.signUp.mockRejectedValue(new Error('boom'));

        await expect(build().setup(dto)).rejects.toThrow('boom');
        expect(session.rollback).toHaveBeenCalled();
    });
});
