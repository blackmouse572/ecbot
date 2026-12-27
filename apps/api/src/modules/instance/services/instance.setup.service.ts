import { EntityManager } from '@mikro-orm/postgresql';
import {
    ForbiddenException,
    Injectable,
    InternalServerErrorException,
} from '@nestjs/common';
import { isEnterpriseEdition } from 'src/app/enterprise.loader';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { AuthService } from 'src/modules/auth/services/auth.service';
import { CountryService } from 'src/modules/country/services/country.service';
import {
    INSTANCE_SETUP_COUNTRY,
    INSTANCE_SETUP_LOCK,
    INSTANCE_SIGN_UP_OPEN_KEY,
} from 'src/modules/instance/constants/instance.constant';
import { InstanceSetupRequestDto } from 'src/modules/instance/dtos/request/instance.setup.request.dto';
import { ENUM_INSTANCE_STATUS_CODE_ERROR } from 'src/modules/instance/enums/instance.status-code.enum';
import { ENUM_PASSWORD_HISTORY_TYPE } from 'src/modules/password-history/enums/password-history.enum';
import { PasswordHistoryService } from 'src/modules/password-history/services/password-history.service';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { RoleService } from 'src/modules/role/services/role.service';
import { SystemSettingRepository } from 'src/modules/system-setting/repository/repositories/system-setting.repository';
import { UserService } from 'src/modules/user/services/user.service';
import { VerificationService } from 'src/modules/verification/services/verification.service';

/**
 * First-run setup of a self-hosted server: the first visitor creates the
 * superadmin account, and the page closes for good once any account exists.
 */
@Injectable()
export class InstanceSetupService {
    constructor(
        private readonly em: EntityManager,
        private readonly authService: AuthService,
        private readonly userService: UserService,
        private readonly roleService: RoleService,
        private readonly countryService: CountryService,
        private readonly verificationService: VerificationService,
        private readonly passwordHistoryService: PasswordHistoryService,
        private readonly activityService: ActivityService,
        private readonly systemSettingRepository: SystemSettingRepository
    ) {}

    async setup({
        name,
        email,
        password,
        signUpOpen,
    }: InstanceSetupRequestDto): Promise<void> {
        if (isEnterpriseEdition()) {
            throw this.done();
        }

        const [role, country] = await Promise.all([
            this.roleService.findOneByName('superadmin'),
            this.countryService.findOneByAlpha2(INSTANCE_SETUP_COUNTRY),
        ]);
        if (!role || !country) {
            // Seeded by the first migration; missing means a broken database.
            throw new InternalServerErrorException({
                message: 'http.serverError.internalServerError',
            });
        }

        const hash = await this.authService.createPassword(password);
        const session = this.em.fork();
        await session.begin();

        try {
            // Two visitors racing: the second waits here, then sees the first
            // account and is refused.
            await session.execute('select pg_advisory_xact_lock(hashtext(?))', [
                INSTANCE_SETUP_LOCK,
            ]);
            if ((await this.userService.getTotal({}, { em: session })) > 0) {
                throw this.done();
            }

            const user = await this.userService.signUp(
                role.id,
                {
                    email: email.toLowerCase(),
                    name,
                    country: country.id,
                    password,
                },
                hash,
                { em: session }
            );

            // The owner is setting up their own server: no email round trip.
            const verification =
                await this.verificationService.createEmailByUser(user, {
                    em: session,
                });
            await this.verificationService.verify(verification, {
                em: session,
            });
            await this.userService.updateVerificationEmail(user, {
                em: session,
            });
            await this.passwordHistoryService.createByAdmin(
                user,
                { by: user.id, type: ENUM_PASSWORD_HISTORY_TYPE.SIGN_UP },
                { em: session }
            );
            await this.activityService.createByAdmin(
                user,
                user.id,
                {
                    action: ENUM_ACTIVITY_ACTION.CREATE,
                    subject: ENUM_POLICY_SUBJECT.USER,
                    metadata: { user: { id: user.id } },
                },
                { em: session }
            );
            await this.systemSettingRepository.create(
                {
                    key: INSTANCE_SIGN_UP_OPEN_KEY,
                    value: signUpOpen,
                    createdBy: user.id,
                    updatedBy: user.id,
                },
                { em: session }
            );

            await session.commit();
        } catch (err: unknown) {
            await session.rollback();
            throw err;
        }
    }

    private done(): ForbiddenException {
        return new ForbiddenException({
            statusCode: ENUM_INSTANCE_STATUS_CODE_ERROR.SETUP_DONE,
            message: 'instance.error.setupDone',
        });
    }
}
