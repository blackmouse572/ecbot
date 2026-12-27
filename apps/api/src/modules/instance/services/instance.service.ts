import {
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEnterpriseEdition } from 'src/app/enterprise.loader';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { InstanceAdminResponseDto } from 'src/modules/instance/dtos/response/instance.admin.response.dto';
import { InstanceResponseDto } from 'src/modules/instance/dtos/response/instance.response.dto';
import { INSTANCE_SIGN_UP_OPEN_KEY } from 'src/modules/instance/constants/instance.constant';
import { ENUM_INSTANCE_STATUS_CODE_ERROR } from 'src/modules/instance/enums/instance.status-code.enum';
import { InvitationService } from 'src/modules/invitation/services/invitation.service';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { SystemSettingRepository } from 'src/modules/system-setting/repository/repositories/system-setting.repository';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import { UserService } from 'src/modules/user/services/user.service';

/**
 * This server's own state: whether first-run setup is still open, the
 * sign-up switch, and which optional services are configured.
 */
@Injectable()
export class InstanceService {
    constructor(
        private readonly userService: UserService,
        private readonly configService: ConfigService,
        private readonly systemSettingRepository: SystemSettingRepository,
        private readonly invitationService: InvitationService,
        private readonly activityService: ActivityService
    ) {}

    async get(): Promise<InstanceResponseDto> {
        const [setupRequired, signUpOpen] = await Promise.all([
            this.isSetupRequired(),
            this.isSignUpOpen(),
        ]);

        return {
            setupRequired,
            signUpOpen,
            emailEnabled: this.isConfigured('resend.api.key'),
        };
    }

    async getAdmin(): Promise<InstanceAdminResponseDto> {
        this.assertSelfHosted();

        return {
            signUpOpen: await this.isSignUpOpen(),
            storageEnabled: this.isConfigured(
                'aws.s3.config.private.credential.key'
            ),
            emailEnabled: this.isConfigured('resend.api.key'),
            turnstileEnabled: this.isConfigured('turnstile.secretKey'),
        };
    }

    /** Hosted Ecbot never shows /setup; a self-hosted server until its first account. */
    async isSetupRequired(): Promise<boolean> {
        if (isEnterpriseEdition()) {
            return false;
        }

        return (await this.userService.getTotal()) === 0;
    }

    /** Always open on hosted Ecbot; on a self-hosted server no row means open. */
    async isSignUpOpen(): Promise<boolean> {
        if (isEnterpriseEdition()) {
            return true;
        }

        const row = await this.systemSettingRepository.findByKey(
            INSTANCE_SIGN_UP_OPEN_KEY
        );

        return row?.value !== false;
    }

    /**
     * Until the first account exists only /setup may create one, so nobody
     * can take the server before its owner. After that, closed sign-up still
     * lets invited people create their account.
     */
    async assertSignUpAllowed(email: string): Promise<void> {
        if (await this.isSetupRequired()) {
            throw this.signUpClosed();
        }

        if (await this.isSignUpOpen()) {
            return;
        }

        const invitations =
            await this.invitationService.findPendingForEmail(email);
        if (invitations.length === 0) {
            throw this.signUpClosed();
        }
    }

    async updateSignUp(
        open: boolean,
        user: UserEntity
    ): Promise<InstanceAdminResponseDto> {
        this.assertSelfHosted();

        const from = await this.isSignUpOpen();
        const existing = await this.systemSettingRepository.findByKey(
            INSTANCE_SIGN_UP_OPEN_KEY
        );

        if (existing) {
            existing.value = open;
            await this.systemSettingRepository.save(existing, {
                actionBy: user.id,
            });
        } else {
            await this.systemSettingRepository.create({
                key: INSTANCE_SIGN_UP_OPEN_KEY,
                value: open,
                createdBy: user.id,
                updatedBy: user.id,
            });
        }

        await this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.UPDATE,
            subject: ENUM_POLICY_SUBJECT.UTILITIES,
            metadata: { setting: INSTANCE_SIGN_UP_OPEN_KEY, from, to: open },
        });

        return this.getAdmin();
    }

    /** Hosted Ecbot runs these settings from its own admin app. */
    private assertSelfHosted(): void {
        if (isEnterpriseEdition()) {
            throw new NotFoundException({
                statusCode: ENUM_INSTANCE_STATUS_CODE_ERROR.SELF_HOSTED_ONLY,
                message: 'instance.error.selfHostedOnly',
            });
        }
    }

    private signUpClosed(): ForbiddenException {
        return new ForbiddenException({
            statusCode: ENUM_INSTANCE_STATUS_CODE_ERROR.SIGN_UP_CLOSED,
            message: 'instance.error.signUpClosed',
        });
    }

    private isConfigured(path: string): boolean {
        return !!this.configService.get<string>(path);
    }
}
