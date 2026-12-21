import { NotificationService } from '@app/modules/notification/services/notification.service';
import { WorkspaceMemberRepository } from '@app/modules/workspace/repository/repositories/workspace-member.repository';
import { Injectable, Logger } from '@nestjs/common';
import { ENUM_ORDER_STATUS } from '../enums/order.enum';
import { OrderEntity } from '../repository/entities/order.entity';
import { canSeeOrders } from '../utils/order-readers.util';

/** Tells the team about an order the bot saved from chat. Never throws. */
@Injectable()
export class OrderNoticeService {
    private readonly logger = new Logger(OrderNoticeService.name);

    constructor(
        private readonly notificationService: NotificationService,
        private readonly workspaceMemberRepository: WorkspaceMemberRepository
    ) {}

    async botSaved(
        workspaceId: string,
        order: OrderEntity,
        language?: string
    ): Promise<void> {
        try {
            const members = (
                await this.workspaceMemberRepository.findActiveByWorkspace(
                    workspaceId
                )
            ).filter(canSeeOrders);
            const kind = order.needsReview
                ? 'review'
                : order.status === ENUM_ORDER_STATUS.CONFIRMED
                  ? 'confirmed'
                  : 'pending';
            await Promise.all(
                members.map(member =>
                    this.notificationService
                        .createOrderNotice(member.user.id, {
                            orderId: order.id,
                            workspaceId,
                            workspaceSlug: member.workspace.slug,
                            kind,
                            customerName: order.customer.name ?? '',
                            items: order.items.getItems().length,
                            total: order.total,
                            currency: order.currency,
                            language,
                        })
                        .catch((err: unknown) =>
                            this.logger.error(
                                `Order notice to ${member.user.id} failed: ${(err as Error).message}`
                            )
                        )
                )
            );
        } catch (err: unknown) {
            this.logger.error(
                `Order notice for ${order.id} failed: ${(err as Error).message}`
            );
        }
    }
}
