import { CustomerModule } from '@app/modules/customer/customer.module';
import { CustomerRepositoryModule } from '@app/modules/customer/repository/customer.repository.module';
import { NotificationModule } from '@app/modules/notification/notification.module';
import { WorkspaceRepositoryModule } from '@app/modules/workspace/repository/workspace.repository.module';
import { Module } from '@nestjs/common';
import { OrderRepositoryModule } from './repository/order.repository.module';
import { OrderBotService } from './services/order-bot.service';
import { OrderImportService } from './services/order-import.service';
import { OrderNoticeService } from './services/order-notice.service';
import { OrderSettingsService } from './services/order-settings.service';
import { OrderService } from './services/order.service';
import { ProductGroupService } from './services/product-group.service';

@Module({
    imports: [
        OrderRepositoryModule,
        CustomerRepositoryModule,
        CustomerModule,
        NotificationModule,
        WorkspaceRepositoryModule,
    ],
    providers: [
        OrderService,
        OrderBotService,
        OrderNoticeService,
        OrderImportService,
        OrderSettingsService,
        ProductGroupService,
    ],
    exports: [
        OrderService,
        OrderBotService,
        OrderImportService,
        OrderSettingsService,
        ProductGroupService,
    ],
})
export class OrderModule {}
