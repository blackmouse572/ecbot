import { Module } from '@nestjs/common';
import { ActivityModule } from 'src/modules/activity/activity.module';
import { AuthModule } from 'src/modules/auth/auth.module';
import { CountryModule } from 'src/modules/country/country.module';
import { InvitationModule } from 'src/modules/invitation/invitation.module';
import { PasswordHistoryModule } from 'src/modules/password-history/password-history.module';
import { RoleModule } from 'src/modules/role/role.module';
import { SystemSettingRepositoryModule } from 'src/modules/system-setting/repository/system-setting.repository.module';
import { UserModule } from 'src/modules/user/user.module';
import { VerificationModule } from 'src/modules/verification/verification.module';
import { InstanceService } from './services/instance.service';
import { InstanceSetupService } from './services/instance.setup.service';

@Module({
    providers: [InstanceService, InstanceSetupService],
    exports: [InstanceService, InstanceSetupService],
    controllers: [],
    imports: [
        ActivityModule,
        AuthModule,
        CountryModule,
        InvitationModule,
        PasswordHistoryModule,
        RoleModule,
        SystemSettingRepositoryModule,
        UserModule,
        VerificationModule,
    ],
})
export class InstanceModule {}
