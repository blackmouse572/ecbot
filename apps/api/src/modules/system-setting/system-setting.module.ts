import { Module } from '@nestjs/common';
import { AiProviderRepositoryModule } from 'src/modules/ai-provider/repository/ai-provider.repository.module';
import { ActivityModule } from 'src/modules/activity/activity.module';
import { ChatbotModule } from 'src/modules/chatbot/chatbot.module';
import { SystemSettingRepositoryModule } from './repository/system-setting.repository.module';
import { SystemSettingService } from './services/system-setting.service';

@Module({
    imports: [
        ActivityModule,
        AiProviderRepositoryModule,
        ChatbotModule,
        SystemSettingRepositoryModule,
    ],
    providers: [SystemSettingService],
    exports: [SystemSettingService],
})
export class SystemSettingModule {}
