import { Module } from '@nestjs/common';
import { ActivityModule } from 'src/modules/activity/activity.module';
import { SystemSettingRepositoryModule } from './repository/system-setting.repository.module';
import { SystemSettingService } from './services/system-setting.service';

@Module({
    imports: [ActivityModule, SystemSettingRepositoryModule],
    providers: [SystemSettingService],
    exports: [SystemSettingService],
})
export class SystemSettingModule {}
