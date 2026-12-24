import { KnowledgeBaseRepositoryModule } from '../knowledge-base/repository/knowledge-base.repository.module';
import { ToolInvocationRepository } from '@app/modules/tool/repository/repositories/tool-invocation.repository';
import { AccountRepositoryModule } from '@app/modules/account/repository/account.repository.module';
import { ActivityModule } from '@app/modules/activity/activity.module';
import { AwsModule } from '@app/modules/aws/aws.module';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { WorkspaceRepositoryModule } from '@app/modules/workspace/repository/workspace.repository.module';
import { ConversationRepositoryModule } from '@app/modules/conversation/repository/conversation.repository.module';
import { CloudTasksQueueModule } from '@app/worker/cloud-tasks-queue.module';
import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CustomerRepositoryModule } from './repository/customer.repository.module';
import { ContactPointService } from './services/contact-point.service';
import { CustomerMergeSuggestionService } from './services/customer-merge-suggestion.service';
import { CustomerTagAssignmentService } from './services/customer-tag-assignment.service';
import { CustomerTagClassifierService } from './services/customer-tag-classifier.service';
import { CustomerTagClassifierTaskService } from './services/customer-tag-classifier-task.service';
import { CustomerTagService } from './services/customer-tag.service';
import { CustomerErasureService } from './services/customer-erasure.service';
import { CustomerService } from './services/customer.service';
import { CustomerAdminService } from './services/customer.admin.service';
import { CustomerTagAdminService } from './services/customer-tag.admin.service';
import { CustomerMarketingService } from './services/customer-marketing.service';
import { CustomerFactService } from './services/customer-fact.service';
import { CustomerArrivalService } from './services/customer-arrival.service';
import { CustomerProductMarketingService } from './services/customer-product-marketing.service';
import { TrackedLinkAttributionService } from './services/tracked-link-attribution.service';
import { CustomerMarketingSignalService } from './services/customer-marketing-signal.service';
import { CustomerMarketingBackfillService } from './services/customer-marketing-backfill.service';
import { OrderRepositoryModule } from '@app/modules/order/repository/order.repository.module';
import { TrackedLinkService } from './services/tracked-link.service';

@Module({
    imports: [
        ConfigModule,
        HttpModule,
        CustomerRepositoryModule,
        NotificationModule,
        WorkspaceRepositoryModule,
        ConversationRepositoryModule,
        CloudTasksQueueModule,
        AwsModule,
        ActivityModule,
        AccountRepositoryModule,
        OrderRepositoryModule,
        KnowledgeBaseRepositoryModule,
    ],
    providers: [
        CustomerErasureService,
        CustomerService,
        ContactPointService,
        CustomerTagService,
        CustomerTagAssignmentService,
        CustomerMergeSuggestionService,
        CustomerTagClassifierService,
        CustomerTagClassifierTaskService,
        CustomerAdminService,
        CustomerTagAdminService,
        CustomerMarketingService,
        CustomerProductMarketingService,
        CustomerFactService,
        CustomerArrivalService,
        CustomerMarketingSignalService,
        CustomerMarketingBackfillService,
        TrackedLinkService,
        TrackedLinkAttributionService,
        // Read by the classifier; ToolModule itself is not imported here.
        ToolInvocationRepository,
    ],
    exports: [
        CustomerErasureService,
        CustomerService,
        ContactPointService,
        CustomerTagService,
        CustomerTagAssignmentService,
        CustomerMergeSuggestionService,
        CustomerTagClassifierService,
        CustomerTagClassifierTaskService,
        CustomerAdminService,
        CustomerTagAdminService,
        CustomerMarketingService,
        CustomerProductMarketingService,
        CustomerFactService,
        CustomerArrivalService,
        CustomerMarketingBackfillService,
        TrackedLinkService,
        TrackedLinkAttributionService,
        CustomerRepositoryModule,
    ],
})
export class CustomerModule {}
