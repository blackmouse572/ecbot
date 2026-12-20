import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
    ORDER_CODE_NUMBER_DIGITS,
    ORDER_CODE_PREFIX,
} from '../constants/order.constant';
import { OrderSettingsGetResponseDto } from '../dtos/response/order-settings.get.response.dto';
import { IOrderSettingsUpdate } from '../interfaces/order.interface';
import { OrderSettingsEntity } from '../repository/entities/order-settings.entity';
import { OrderSettingsRepository } from '../repository/repositories/order-settings.repository';

@Injectable()
export class OrderSettingsService {
    constructor(private readonly repository: OrderSettingsRepository) {}

    async get(workspaceId: string): Promise<OrderSettingsGetResponseDto> {
        return this.map(await this.find(workspaceId));
    }

    async isEnabled(workspaceId: string): Promise<boolean> {
        return (await this.find(workspaceId))?.enabled ?? true;
    }

    async update(
        workspaceId: string,
        input: IOrderSettingsUpdate
    ): Promise<OrderSettingsGetResponseDto> {
        const changes = Object.fromEntries(
            Object.entries({
                enabled: input.enabled,
                codePrefix: input.codePrefix?.toUpperCase(),
            }).filter(([, value]) => value !== undefined)
        ) as Partial<OrderSettingsEntity>;

        const saved = await this.find(workspaceId);
        if (saved) {
            return this.map(
                await this.repository.save(Object.assign(saved, changes))
            );
        }
        try {
            return this.map(
                await this.repository.create({
                    workspace: this.repository
                        .getEntityManager()
                        .getReference(WorkspaceEntity, workspaceId),
                    ...changes,
                })
            );
        } catch (error: unknown) {
            // Another first save, or a first generated code, made the row
            // meanwhile: this change goes onto it.
            if (!(error instanceof UniqueConstraintViolationException)) {
                throw error;
            }
            const row = (await this.find(workspaceId)) as OrderSettingsEntity;
            return this.map(
                await this.repository.save(Object.assign(row, changes))
            );
        }
    }

    private find(workspaceId: string): Promise<OrderSettingsEntity | null> {
        // No deletedAt filter: the unique index and the code counter's
        // upsert see every row, so this must too.
        return this.repository.findOne({ workspace: workspaceId });
    }

    private map(
        settings: OrderSettingsEntity | null
    ): OrderSettingsGetResponseDto {
        const codePrefix = settings?.codePrefix ?? ORDER_CODE_PREFIX;
        const next = (settings?.codeSeq ?? 0) + 1;
        return plainToInstance(
            OrderSettingsGetResponseDto,
            {
                enabled: settings?.enabled ?? true,
                codePrefix,
                nextCode: `${codePrefix}-${String(next).padStart(ORDER_CODE_NUMBER_DIGITS, '0')}`,
            },
            { excludeExtraneousValues: true }
        );
    }
}
