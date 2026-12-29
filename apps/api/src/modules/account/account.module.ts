import { AccountTelegramChannelService } from './services/account-telegram-channel.service';
import { AwsModule } from '@app/modules/aws/aws.module';
import { ConversationRepositoryModule } from '@app/modules/conversation/repository/conversation.repository.module';
import { OAuthModule } from '@app/common/oauth/oauth.module';
import { AccountRepositoryModule } from '@app/modules/account/repository/account.repository.module';
import { AccountChannelQuotaService } from './services/account-channel-quota.service';
import { AccountLinkPickService } from './services/account-link-pick.service';
import { AccountService } from '@app/modules/account/services/account.service';
import { ChatbotModule } from '@app/modules/chatbot/chatbot.module';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AccountTokenRefreshScheduler } from './schedulers/account-token-refresh.scheduler';
import { AccountProvisionService } from './services/account-provision.service';
import { AccountRestoreService } from './services/account-restore.service';

@Module({
    imports: [
        AccountRepositoryModule,
        AwsModule,
        ConversationRepositoryModule,
        OAuthModule,
        ChatbotModule,
        ConfigModule,
        ScheduleModule.forRoot(),
        NotificationModule,
        CloudTasksQueueModule,
    ],
    exports: [
        AccountService,
        AccountChannelQuotaService,
        AccountLinkPickService,
        AccountRestoreService,
        AccountProvisionService,
        AccountTelegramChannelService,
    ],
    providers: [
        AccountService,
        AccountChannelQuotaService,
        AccountLinkPickService,
        AccountRestoreService,
        AccountProvisionService,
        AccountTelegramChannelService,
        AccountTokenRefreshScheduler,
    ],
    controllers: [],
})
export class AccountModule {}
