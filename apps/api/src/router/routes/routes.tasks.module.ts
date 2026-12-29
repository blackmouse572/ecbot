import { Module } from '@nestjs/common';
import { ApiKeyModule } from 'src/modules/api-key/api-key.module';
import { EmailTaskController } from 'src/modules/email/controllers/email.task.controller';
import { EmailModule } from 'src/modules/email/email.module';
import { SmsTaskController } from 'src/modules/sms/controllers/sms.task.controller';
import { SmsModule } from 'src/modules/sms/sms.module';
import { FollowupTaskController } from 'src/modules/platform/controllers/followup.task.controller';
import { AgentLearnModule } from 'src/modules/agent-learn/agent-learn.module';
import { AgentLearnTaskController } from 'src/modules/agent-learn/controllers/agent-learn.task.controller';
import { HistoryImportTaskController } from 'src/modules/platform/controllers/history-import.task.controller';
import { InboundEventTaskController } from 'src/modules/platform/controllers/inbound-event.task.controller';
import { ConversationMemoryTaskController } from 'src/modules/platform/controllers/conversation-memory.task.controller';
import { ReplyMissedTaskController } from 'src/modules/platform/controllers/reply-missed.task.controller';
import { PlatformModule } from 'src/modules/platform/platform.module';
import { KnowledgeIngestTaskController } from 'src/modules/knowledge-base/controllers/knowledge-ingest.task.controller';
import { KnowledgeBaseServicesModule } from 'src/modules/knowledge-base/services/services.module';
import { CustomerTagClassifierTaskController } from 'src/modules/customer/controllers/customer-tag-classifier.task.controller';
import { CustomerMarketingBackfillTaskController } from 'src/modules/customer/controllers/customer-marketing-backfill.task.controller';
import { CustomerModule } from 'src/modules/customer/customer.module';
import { MarketingSendTaskController } from 'src/modules/marketing/controllers/marketing-send.task.controller';
import { MarketingPostTaskController } from 'src/modules/marketing/controllers/marketing-post.task.controller';
import { MarketingModule } from 'src/modules/marketing/marketing.module';
import { IntegrationTaskController } from 'src/modules/integration/controllers/integration.task.controller';
import { IntegrationModule } from 'src/modules/integration/integration.module';
import { AccountModule } from 'src/modules/account/account.module';

/**
 * Cloud Tasks callback consumers, one controller per queue
 * (`<feature>.task.controller.ts`). Split out from
 * RoutesSystemModule so this stays a single, focused home as the remaining
 * processors (sms, followup, knowledge-ingest, customer-tag-classifier,
 * session) migrate the same way. Registered under the `/system` prefix in
 * router.module.ts, alongside RoutesSystemModule, so the deployed callback
 * URL (`/api/v1/system/tasks/:queue`) is unchanged.
 */
@Module({
    controllers: [
        EmailTaskController,
        SmsTaskController,
        FollowupTaskController,
        InboundEventTaskController,
        HistoryImportTaskController,
        AgentLearnTaskController,
        ConversationMemoryTaskController,
        ReplyMissedTaskController,
        KnowledgeIngestTaskController,
        CustomerTagClassifierTaskController,
        CustomerMarketingBackfillTaskController,
        MarketingSendTaskController,
        MarketingPostTaskController,
        IntegrationTaskController,
    ],
    providers: [],
    exports: [],
    imports: [
        ApiKeyModule,
        EmailModule.register(),
        SmsModule,
        PlatformModule,
        AgentLearnModule,
        KnowledgeBaseServicesModule,
        CustomerModule,
        MarketingModule,
        AccountModule,
        IntegrationModule,
    ],
})
export class RoutesTasksModule {}
