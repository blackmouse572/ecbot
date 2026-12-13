import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import {
    NotificationPriority,
    NotificationStatus,
    NotificationType,
} from '../../enums/notification.enum';

export class NotificationMetadataResponseDto {
    @ApiProperty({ required: false })
    @Expose()
    actionUrl?: string;

    @ApiProperty({ required: false })
    @Expose()
    actionText?: string;

    @ApiProperty({ required: false, type: Object })
    @Expose()
    data?: Record<string, any>;
}

/**
 * What a user may read about their own notification. Built with
 * `excludeExtraneousValues`, so a field is sent only if it is listed here.
 * Never add `recipient` or `sender` as entities: they are full user rows
 * (password hash, salt, MFA secrets).
 */
export class NotificationResponseDto {
    @ApiProperty()
    @Expose()
    id: string;

    @ApiProperty()
    @Expose()
    title: string;

    @ApiProperty()
    @Expose()
    message: string;

    @ApiProperty({ enum: NotificationType, enumName: 'NotificationType' })
    @Expose()
    type: NotificationType;

    @ApiProperty({
        enum: NotificationPriority,
        enumName: 'NotificationPriority',
    })
    @Expose()
    priority: NotificationPriority;

    @ApiProperty({
        enum: NotificationStatus,
        enumName: 'NotificationStatus',
    })
    @Expose()
    status: NotificationStatus;

    @ApiProperty({ required: false, type: NotificationMetadataResponseDto })
    @Expose()
    @Type(() => NotificationMetadataResponseDto)
    metadata?: NotificationMetadataResponseDto;

    @ApiProperty({ type: [String] })
    @Expose()
    tags: string[];

    @ApiProperty({ required: false })
    @Expose()
    readAt?: Date;

    @ApiProperty({ required: false })
    @Expose()
    archivedAt?: Date;

    @ApiProperty({ required: false })
    @Expose()
    scheduledAt?: Date;

    @ApiProperty({ required: false })
    @Expose()
    expiresAt?: Date;

    @ApiProperty()
    @Expose()
    createdAt: Date;
}
