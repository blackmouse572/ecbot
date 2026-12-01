import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { AccountHistoryImportEntity } from '@app/modules/account/repository/entities/account-history-import.entity';
import { AccountHistoryImportRepository } from '@app/modules/account/repository/repositories/account-history-import.repository';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

@Module({
    providers: [AccountRepository, AccountHistoryImportRepository],
    exports: [AccountRepository, AccountHistoryImportRepository],
    controllers: [],
    imports: [
        MikroOrmModule.forFeature([AccountEntity, AccountHistoryImportEntity]),
    ],
})
export class AccountRepositoryModule {}
