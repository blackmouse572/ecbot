import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { SystemSettingEntity } from './entities/system-setting.entity';
import { SystemSettingRepository } from './repositories/system-setting.repository';

@Module({
    providers: [SystemSettingRepository],
    exports: [SystemSettingRepository],
    controllers: [],
    imports: [MikroOrmModule.forFeature([SystemSettingEntity])],
})
export class SystemSettingRepositoryModule {}
