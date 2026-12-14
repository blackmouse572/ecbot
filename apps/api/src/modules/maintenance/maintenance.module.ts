import { OAuthModule } from '@app/common/oauth/oauth.module';
import { Module } from '@nestjs/common';
import { AccountRepositoryModule } from 'src/modules/account/repository/account.repository.module';
import { ActivityModule } from 'src/modules/activity/activity.module';
import { AwsModule } from 'src/modules/aws/aws.module';
import { RAGRepositoryModule } from 'src/modules/rag/repository/rag.repository.module';
import { SkillRepositoryModule } from 'src/modules/skill/repository/skill.repository.module';
import {
    MAINTENANCE_EXTRA_SCRIPTS,
    MAINTENANCE_SCRIPTS,
} from './constants/maintenance.constant';
import { IMaintenanceScript } from './interfaces/maintenance.interface';
import { MaintenanceAccountTokenReencryptScript } from './scripts/account-token-reencrypt.script';
import { MaintenanceAccountWebhookResubscribeScript } from './scripts/account-webhook-resubscribe.script';
import { MaintenanceBuiltinSkillScript } from './scripts/builtin-skill.script';
import { MaintenanceRagPrivateBucketScript } from './scripts/rag-private-bucket.script';
import { MaintenanceService } from './services/maintenance.service';
import { mergeMaintenanceScripts } from './utils/maintenance-scripts.util';

const SCRIPTS = [
    MaintenanceAccountWebhookResubscribeScript,
    MaintenanceAccountTokenReencryptScript,
    MaintenanceRagPrivateBucketScript,
    MaintenanceBuiltinSkillScript,
];

@Module({
    imports: [
        AccountRepositoryModule,
        ActivityModule,
        AwsModule,
        OAuthModule,
        RAGRepositoryModule,
        SkillRepositoryModule,
    ],
    providers: [
        ...SCRIPTS,
        {
            provide: MAINTENANCE_SCRIPTS,
            // The last argument is the overlay's scripts, when it has any.
            useFactory: (
                ...scripts: (
                    IMaintenanceScript | IMaintenanceScript[] | undefined
                )[]
            ) =>
                mergeMaintenanceScripts(
                    scripts.slice(0, SCRIPTS.length) as IMaintenanceScript[],
                    scripts[SCRIPTS.length] as IMaintenanceScript[] | undefined
                ),
            inject: [
                ...SCRIPTS,
                { token: MAINTENANCE_EXTRA_SCRIPTS, optional: true },
            ],
        },
        MaintenanceService,
    ],
    exports: [MaintenanceService],
})
export class MaintenanceModule {}
