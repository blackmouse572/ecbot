import { MessageModule } from '@app/common/message/message.module';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ActivityModule } from '../activity/activity.module';
import { ApiKeyModule } from '../api-key/api-key.module';
import { AuthModule } from '../auth/auth.module';
import { AwsS3Service } from '../aws/services/aws.s3.service';
import { EmailModule } from '../email/email.module';
import { InvitationModule } from '../invitation/invitation.module';
import { NotificationModule } from '../notification/notification.module';
import { RequestRepositoryModule } from '../requests/repository/requests.repository.module';
import { RoleModule } from '../role/role.module';
import { UserModule } from '../user/user.module';
import { WorkspaceMemberController } from './controllers/workspace.member.controller';
import { WorkspaceController } from './controllers/workspace.owner.controller';
import { WorkspacePolicyGuard } from './guards/workspace.policy.guard';
import { WorkspaceRepositoryModule } from './repository/workspace.repository.module';
import { WorkspaceMemberService } from './services/workspace.member.service';
import { WorkspaceOwnerService } from './services/workspace.owner.service';
import { WorkspaceAdminService } from './services/workspace.admin.service';
import { WorkspaceRequestService } from './services/workspace.request.service';
import { KnowledgeBaseServicesModule } from '../knowledge-base/services/services.module';
import { CustomerModule } from '../customer/customer.module';
import { UserRepositoryModule } from '../user/repository/user.repository.module';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { MemberJoinedEmailService } from './services/member-joined-email.service';
import { OnboardedEmailService } from './services/onboarded-email.service';
import { WorkspaceSeatQuotaService } from './services/workspace-seat-quota.service';
import { WorkspaceInvitationAcceptService } from './services/workspace-invitation-accept.service';
import { WorkspaceAbilityService } from './services/workspace-ability.service';

@Module({
    imports: [
        ApiKeyModule,
        AuthModule,
        UserModule,
        WorkspaceRepositoryModule,
        EmailModule.register(),
        JwtModule,
        MessageModule,
        ActivityModule,
        NotificationModule,
        RoleModule,
        InvitationModule,
        RequestRepositoryModule,
        KnowledgeBaseServicesModule,
        CustomerModule,
        UserRepositoryModule,
        CloudTasksQueueModule,
    ],
    providers: [
        WorkspaceOwnerService,
        WorkspaceAdminService,
        WorkspaceMemberService,
        WorkspaceRequestService,
        AwsS3Service,
        WorkspacePolicyGuard,
        MemberJoinedEmailService,
        OnboardedEmailService,
        WorkspaceSeatQuotaService,
        WorkspaceInvitationAcceptService,
        WorkspaceAbilityService,
    ],
    controllers: [WorkspaceController, WorkspaceMemberController],
    exports: [
        WorkspaceAbilityService,
        WorkspaceOwnerService,
        WorkspaceAdminService,
        WorkspaceMemberService,
        WorkspaceRequestService,
        WorkspaceSeatQuotaService,
        OnboardedEmailService,
    ],
})
export class WorkSpaceModule {}
