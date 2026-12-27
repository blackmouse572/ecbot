import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { isEnterpriseEdition } from 'src/app/enterprise.loader';
import { ENUM_INSTANCE_STATUS_CODE_ERROR } from 'src/modules/instance/enums/instance.status-code.enum';
import { InstanceService } from 'src/modules/instance/services/instance.service';

jest.mock('src/app/enterprise.loader', () => ({
    isEnterpriseEdition: jest.fn(() => false),
}));

describe('InstanceService', () => {
    const admin = { id: 'u1' } as any;
    let users: number;
    let rows: Map<string, { key: string; value: unknown }>;
    let config: Record<string, string | undefined>;
    let pending: unknown[];

    let repository: {
        findByKey: jest.Mock;
        create: jest.Mock;
        save: jest.Mock;
    };
    let activityService: { createByUser: jest.Mock };
    let invitationService: { findPendingForEmail: jest.Mock };

    const build = () =>
        new InstanceService(
            { getTotal: jest.fn(async () => users) } as any,
            { get: jest.fn((key: string) => config[key]) } as any,
            repository as any,
            invitationService as any,
            activityService as any
        );

    beforeEach(() => {
        (isEnterpriseEdition as jest.Mock).mockReturnValue(false);
        users = 0;
        rows = new Map();
        config = {};
        pending = [];
        repository = {
            findByKey: jest.fn(async (key: string) => rows.get(key) ?? null),
            create: jest.fn(async (data: { key: string; value: unknown }) => {
                rows.set(data.key, data);

                return data;
            }),
            save: jest.fn(async row => row),
        };
        activityService = { createByUser: jest.fn() };
        invitationService = {
            findPendingForEmail: jest.fn(async () => pending),
        };
    });

    describe('get', () => {
        it('asks for setup on an open-edition server with no account', async () => {
            expect(await build().get()).toEqual({
                setupRequired: true,
                signUpOpen: true,
                emailEnabled: false,
            });
        });

        it('does not ask for setup once an account exists', async () => {
            users = 1;

            expect((await build().get()).setupRequired).toBe(false);
        });

        it('never asks for setup on the hosted edition', async () => {
            (isEnterpriseEdition as jest.Mock).mockReturnValue(true);

            expect((await build().get()).setupRequired).toBe(false);
        });

        it('reads the sign-up switch and the email key', async () => {
            users = 1;
            rows.set('SIGN_UP_OPEN', { key: 'SIGN_UP_OPEN', value: false });
            config['resend.api.key'] = 're_123';

            expect(await build().get()).toEqual({
                setupRequired: false,
                signUpOpen: false,
                emailEnabled: true,
            });
        });
    });

    describe('getAdmin', () => {
        it('reports what is set up, never the values', async () => {
            config['aws.s3.config.private.credential.key'] = 'key';
            config['turnstile.secretKey'] = 'secret';

            expect(await build().getAdmin()).toEqual({
                signUpOpen: true,
                storageEnabled: true,
                emailEnabled: false,
                turnstileEnabled: true,
            });
        });
    });

    describe('assertSignUpAllowed', () => {
        it('refuses public sign-up while the server still needs its first account', async () => {
            const error = await build()
                .assertSignUpAllowed('a@b.vn')
                .catch(e => e);

            expect(error).toBeInstanceOf(ForbiddenException);
            expect(error.getResponse()).toMatchObject({
                statusCode: ENUM_INSTANCE_STATUS_CODE_ERROR.SIGN_UP_CLOSED,
            });
        });

        it('lets anyone sign up while sign-up is open', async () => {
            users = 1;
            await expect(
                build().assertSignUpAllowed('a@b.vn')
            ).resolves.toBeUndefined();
            expect(
                invitationService.findPendingForEmail
            ).not.toHaveBeenCalled();
        });

        it('lets an invited email sign up while sign-up is closed', async () => {
            users = 1;
            rows.set('SIGN_UP_OPEN', { key: 'SIGN_UP_OPEN', value: false });
            pending = [{ id: 'inv1' }];

            await expect(
                build().assertSignUpAllowed('a@b.vn')
            ).resolves.toBeUndefined();
            expect(invitationService.findPendingForEmail).toHaveBeenCalledWith(
                'a@b.vn'
            );
        });

        it('refuses anyone else while sign-up is closed', async () => {
            users = 1;
            rows.set('SIGN_UP_OPEN', { key: 'SIGN_UP_OPEN', value: false });

            const error = await build()
                .assertSignUpAllowed('a@b.vn')
                .catch(e => e);

            expect(error).toBeInstanceOf(ForbiddenException);
            expect(error.getResponse()).toMatchObject({
                statusCode: ENUM_INSTANCE_STATUS_CODE_ERROR.SIGN_UP_CLOSED,
                message: 'instance.error.signUpClosed',
            });
        });
    });

    describe('hosted edition', () => {
        beforeEach(() => {
            (isEnterpriseEdition as jest.Mock).mockReturnValue(true);
            users = 1;
        });

        it('keeps public sign-up open whatever is saved', async () => {
            rows.set('SIGN_UP_OPEN', { key: 'SIGN_UP_OPEN', value: false });

            await expect(
                build().assertSignUpAllowed('a@b.vn')
            ).resolves.toBeUndefined();
            expect((await build().get()).signUpOpen).toBe(true);
        });

        it('refuses the server settings, which are self-hosted only', async () => {
            await expect(build().getAdmin()).rejects.toBeInstanceOf(
                NotFoundException
            );
            await expect(
                build().updateSignUp(false, admin)
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(repository.create).not.toHaveBeenCalled();
        });
    });

    describe('updateSignUp', () => {
        it('saves the switch and logs the change', async () => {
            const result = await build().updateSignUp(false, admin);

            expect(rows.get('SIGN_UP_OPEN')?.value).toBe(false);
            expect(result.signUpOpen).toBe(false);
            expect(activityService.createByUser).toHaveBeenCalledWith(
                admin,
                expect.objectContaining({
                    metadata: {
                        setting: 'SIGN_UP_OPEN',
                        from: true,
                        to: false,
                    },
                })
            );
        });

        it('updates an existing row', async () => {
            const row = { key: 'SIGN_UP_OPEN', value: false };
            rows.set('SIGN_UP_OPEN', row);

            await build().updateSignUp(true, admin);

            expect(repository.save).toHaveBeenCalledWith(
                expect.objectContaining({ value: true }),
                { actionBy: 'u1' }
            );
        });
    });
});
