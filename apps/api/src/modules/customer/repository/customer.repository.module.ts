import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { ContactPointEntity } from './entities/contact-point.entity';
import { CustomerMarketingStateEntity } from './entities/customer-marketing-state.entity';
import { CustomerFactEntity } from './entities/customer-fact.entity';
import { CustomerArrivalEntity } from './entities/customer-arrival.entity';
import { CustomerArrivalRepository } from './repositories/customer-arrival.repository';
import { CustomerProductReactionEntity } from './entities/customer-product-reaction.entity';
import { MarketingEventEntity } from './entities/marketing-event.entity';
import { MarketingBackfillRunEntity } from './entities/marketing-backfill-run.entity';
import { MarketingBackfillRunRepository } from './repositories/marketing-backfill-run.repository';
import { CustomerMarketingStateRepository } from './repositories/customer-marketing-state.repository';
import { CustomerFactRepository } from './repositories/customer-fact.repository';
import { CustomerProductReactionRepository } from './repositories/customer-product-reaction.repository';
import { MarketingEventRepository } from './repositories/marketing-event.repository';
import { CustomerMergeSuggestionEntity } from './entities/customer-merge-suggestion.entity';
import { CustomerTagAssignmentEntity } from './entities/customer-tag-assignment.entity';
import { CustomerTagEventEntity } from './entities/customer-tag-event.entity';
import { CustomerTagEntity } from './entities/customer-tag.entity';
import { CustomerEntity } from './entities/customer.entity';
import { TrackedLinkEntity } from './entities/tracked-link.entity';
import { ContactPointRepository } from './repositories/contact-point.repository';
import { CustomerMergeSuggestionRepository } from './repositories/customer-merge-suggestion.repository';
import { CustomerTagAssignmentRepository } from './repositories/customer-tag-assignment.repository';
import { CustomerTagEventRepository } from './repositories/customer-tag-event.repository';
import { CustomerTagRepository } from './repositories/customer-tag.repository';
import { CustomerRepository } from './repositories/customer.repository';
import { TrackedLinkRepository } from './repositories/tracked-link.repository';

@Module({
    imports: [
        MikroOrmModule.forFeature([
            CustomerEntity,
            ContactPointEntity,
            CustomerTagEntity,
            CustomerTagAssignmentEntity,
            CustomerTagEventEntity,
            CustomerMergeSuggestionEntity,
            CustomerMarketingStateEntity,
            MarketingEventEntity,
            CustomerProductReactionEntity,
            CustomerFactEntity,
            CustomerArrivalEntity,
            MarketingBackfillRunEntity,
            TrackedLinkEntity,
        ]),
    ],
    providers: [
        CustomerRepository,
        ContactPointRepository,
        CustomerTagRepository,
        CustomerTagAssignmentRepository,
        CustomerTagEventRepository,
        CustomerMergeSuggestionRepository,
        CustomerMarketingStateRepository,
        MarketingEventRepository,
        CustomerProductReactionRepository,
        CustomerFactRepository,
        CustomerArrivalRepository,
        MarketingBackfillRunRepository,
        TrackedLinkRepository,
    ],
    exports: [
        CustomerRepository,
        ContactPointRepository,
        CustomerTagRepository,
        CustomerTagAssignmentRepository,
        CustomerTagEventRepository,
        CustomerMergeSuggestionRepository,
        CustomerMarketingStateRepository,
        MarketingEventRepository,
        CustomerProductReactionRepository,
        CustomerFactRepository,
        CustomerArrivalRepository,
        MarketingBackfillRunRepository,
        TrackedLinkRepository,
    ],
})
export class CustomerRepositoryModule {}
