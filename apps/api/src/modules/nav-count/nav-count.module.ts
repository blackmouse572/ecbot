import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { CustomerMergeSuggestionEntity } from '@app/modules/customer/repository/entities/customer-merge-suggestion.entity';
import { CustomerMergeSuggestionRepository } from '@app/modules/customer/repository/repositories/customer-merge-suggestion.repository';
import { ToolEntity } from '@app/modules/tool/repository/entities/tool.entity';
import { ToolRepository } from '@app/modules/tool/repository/repositories/tool.repository';
import { CustomerMarketingStateEntity } from '@app/modules/customer/repository/entities/customer-marketing-state.entity';
import { CustomerMarketingStateRepository } from '@app/modules/customer/repository/repositories/customer-marketing-state.repository';
import { KnowledgeGapEntity } from '@app/modules/knowledge-base/repository/entities/knowledge-gap.entity';
import { KnowledgeGapRepository } from '@app/modules/knowledge-base/repository/repositories/knowledge-gap.repository';
import { OrderEntity } from '@app/modules/order/repository/entities/order.entity';
import { OrderRepository } from '@app/modules/order/repository/repositories/order.repository';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { NavCountService } from './services/nav-count.service';

// Self-contained: the count repositories only need the (global)
// EntityManager, so we re-provide them here rather than coupling to the
// customer / account / tool modules.
@Module({
    imports: [
        MikroOrmModule.forFeature([
            CustomerMergeSuggestionEntity,
            AccountEntity,
            ToolEntity,
            CustomerMarketingStateEntity,
            KnowledgeGapEntity,
            OrderEntity,
        ]),
    ],
    providers: [
        CustomerMergeSuggestionRepository,
        AccountRepository,
        ToolRepository,
        CustomerMarketingStateRepository,
        KnowledgeGapRepository,
        OrderRepository,
        NavCountService,
    ],
    exports: [NavCountService],
})
export class NavCountModule {}
