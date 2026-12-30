import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { AccountRepositoryModule } from '@app/modules/account/repository/account.repository.module';
import { ChatbotRepositoryModule } from '@app/modules/chatbot/repository/chatbot.repository.module';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { PlatformModule } from '@app/modules/platform/platform.module';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { AgentLearnRepositoryModule } from './repository/agent-learn.repository.module';
import { AgentLearnAiService } from './services/agent-learn-ai.service';
import { AgentLearnPruneScheduler } from './schedulers/agent-learn-prune.scheduler';
import { AgentLearnService } from './services/agent-learn.service';

@Module({
    imports: [
        HttpModule,
        CloudTasksQueueModule,
        AccountRepositoryModule,
        AgentLearnRepositoryModule,
        ChatbotRepositoryModule,
        NotificationModule,
        PlatformModule,
    ],
    providers: [
        AgentLearnAiService,
        AgentLearnService,
        AgentLearnPruneScheduler,
    ],
    exports: [AgentLearnService],
    controllers: [], // per project convention, controllers register in routes.{access}.module.ts
})
export class AgentLearnModule {}
