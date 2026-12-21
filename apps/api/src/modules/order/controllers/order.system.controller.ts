import { ApiKeySystemProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { OrderSystemSaveDoc } from '../docs/order.system.doc';
import { OrderSystemSaveRequestDto } from '../dtos/request/order.system-save.request.dto';
import { OrderGetResponseDto } from '../dtos/response/order.get.response.dto';
import { OrderBotService } from '../services/order-bot.service';
import { OrderService } from '../services/order.service';

/** Back-channel for the `save_order` system tool. */
@ApiTags('modules.system.order')
@ApiKeySystemProtected()
@Controller({
    version: '1',
    path: '/customers/:customerId/orders',
})
export class OrderSystemController {
    constructor(
        private readonly orderBotService: OrderBotService,
        private readonly orderService: OrderService
    ) {}

    @OrderSystemSaveDoc()
    @Response('order.system.save')
    @Post('/')
    async save(
        @Param('customerId', ParseUUIDPipe) customerId: string,
        @Body() dto: OrderSystemSaveRequestDto
    ): Promise<IResponse<OrderGetResponseDto>> {
        const order = await this.orderBotService.save(customerId, dto);
        return { data: this.orderService.mapGet(order) };
    }
}
