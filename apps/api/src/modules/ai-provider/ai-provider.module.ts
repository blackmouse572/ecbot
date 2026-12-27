import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ActivityModule } from 'src/modules/activity/activity.module';
import { SystemSettingRepositoryModule } from 'src/modules/system-setting/repository/system-setting.repository.module';
import { SystemSettingModule } from 'src/modules/system-setting/system-setting.module';
import { AiProviderRepositoryModule } from './repository/ai-provider.repository.module';
import { AiProviderClientService } from './services/ai-provider-client.service';
import { AiProviderFeatureService } from './services/ai-provider-feature.service';
import { AiProviderJobService } from './services/ai-provider-job.service';
import { AiProviderModelPickerService } from './services/ai-provider-model-picker.service';
import { AiProviderService } from './services/ai-provider.service';

@Module({
    imports: [
        ActivityModule,
        AiProviderRepositoryModule,
        HttpModule,
        SystemSettingModule,
        SystemSettingRepositoryModule,
    ],
    providers: [
        AiProviderService,
        AiProviderClientService,
        AiProviderFeatureService,
        AiProviderJobService,
        AiProviderModelPickerService,
    ],
    exports: [AiProviderService, AiProviderFeatureService],
})
export class AiProviderModule {}
