import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { ENUM_ACCOUNT_HISTORY_IMPORT_STATUS } from '../../enums/account-history-import.enum';

/** A channel's import of its old messages, as the channel list and detail show it. */
export class AccountHistoryImportResponseDto {
    @ApiProperty({ enum: ENUM_ACCOUNT_HISTORY_IMPORT_STATUS })
    @Expose()
    status: ENUM_ACCOUNT_HISTORY_IMPORT_STATUS;

    @ApiProperty({ description: 'How far back the import reaches, in days' })
    @Expose()
    days: number;

    @ApiProperty({ description: 'Start of the import window' })
    @Expose()
    since: Date;

    @ApiProperty({
        description: 'Conversations in the window; null until listed',
        nullable: true,
        type: Number,
    })
    @Expose()
    total: number | null;

    @ApiProperty({ description: 'Conversations imported so far' })
    @Expose()
    done: number;

    @ApiProperty({ description: 'Messages imported so far' })
    @Expose()
    messages: number;

    @ApiProperty({ description: 'Customers the import added' })
    @Expose()
    newCustomers: number;

    @ApiProperty({ nullable: true, type: Date })
    @Expose()
    startedAt: Date | null;

    @ApiProperty({ nullable: true, type: Date })
    @Expose()
    finishedAt: Date | null;
}
