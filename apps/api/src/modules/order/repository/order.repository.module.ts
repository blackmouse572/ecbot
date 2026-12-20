import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { OrderItemEntity } from './entities/order-item.entity';
import { OrderSettingsEntity } from './entities/order-settings.entity';
import { OrderEntity } from './entities/order.entity';
import { ProductGroupEntity } from './entities/product-group.entity';
import { OrderSettingsRepository } from './repositories/order-settings.repository';
import { OrderRepository } from './repositories/order.repository';
import { ProductGroupRepository } from './repositories/product-group.repository';

@Module({
    imports: [
        MikroOrmModule.forFeature([
            ProductGroupEntity,
            OrderEntity,
            OrderItemEntity,
            OrderSettingsEntity,
        ]),
    ],
    providers: [
        OrderRepository,
        ProductGroupRepository,
        OrderSettingsRepository,
    ],
    exports: [OrderRepository, ProductGroupRepository, OrderSettingsRepository],
})
export class OrderRepositoryModule {}
