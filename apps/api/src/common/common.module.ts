import { MikroOrmModule } from '@mikro-orm/nestjs';
import { CacheModule, CacheOptions } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClsModule } from 'nestjs-cls';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { loadEnterpriseConfigs } from 'src/app/enterprise.loader';
import {
    DatabaseModule,
    DatabaseOptionModule,
} from 'src/common/database/database.module';
import { DatabaseOptionService } from 'src/common/database/services/database.options.service';
import { FileModule } from 'src/common/file/file.module';
import { HelperModule } from 'src/common/helper/helper.module';
import { LoggerOptionModule } from 'src/common/logger/logger.option.module';
import { LoggerOptionService } from 'src/common/logger/services/logger.option.service';
import { MessageModule } from 'src/common/message/message.module';
import { PaginationModule } from 'src/common/pagination/pagination.module';
import { QueueModule } from 'src/common/queue/queue.module';
import { RequestModule } from 'src/common/request/request.module';
import configs from 'src/configs';
import { AuthModule } from 'src/modules/auth/auth.module';
import { PolicyModule } from 'src/modules/policy/policy.module';
import { FacebookModule } from './facebook/facebook.module';
import { ComposioModule } from './composio/composio.module';
import { createCacheRedisStore } from './redis/cache-redis-store.factory';
import { RedisFailoverCacheStore } from './redis/redis-failover-cache.store';
import { REDIS_FAILOVER_CACHE } from './redis/redis-failover.constant';
import { RedisFailoverService } from './redis/redis-failover.service';
import { RedisModule } from './redis/redis.module';

@Module({
    controllers: [],
    providers: [],
    imports: [
        RedisModule,
        ClsModule.forRoot({
            global: true,
            middleware: { mount: true, saveReq: true },
        }),
        ConfigModule.forRoot({
            load: [...configs, ...loadEnterpriseConfigs()],
            isGlobal: true,
            cache: true,
            envFilePath: ['.env'],
            expandVariables: false,
        }),
        MikroOrmModule.forRootAsync({
            imports: [DatabaseOptionModule],
            // contextName: DATABASE_CONNECTION_NAME,
            inject: [DatabaseOptionService],
            useFactory: (databaseService: DatabaseOptionService) =>
                databaseService.createMikroOrmOptions(),
        }),
        CacheModule.registerAsync({
            isGlobal: true,
            imports: [ConfigModule, RedisModule],
            useFactory: async (
                configService: ConfigService,
                cacheFailover: RedisFailoverService
            ): Promise<CacheOptions> => ({
                max: configService.get<number>('redis.cached.max'),
                ttl: configService.get<number>('redis.cached.ttl'),
                // Redis, or an in-process map while Redis is failing. Its own
                // failover state: this client failing must not move the
                // queue client onto fallbacks.
                stores: [
                    new RedisFailoverCacheStore(
                        createCacheRedisStore(configService),
                        cacheFailover
                    ),
                ],
            }),
            inject: [ConfigService, REDIS_FAILOVER_CACHE],
        }),
        PinoLoggerModule.forRootAsync({
            imports: [LoggerOptionModule],
            inject: [LoggerOptionService],
            useFactory: async (loggerOptionService: LoggerOptionService) => {
                return loggerOptionService.createOptions();
            },
        }),
        MessageModule.forRoot(),
        HelperModule.forRoot(),
        RequestModule.forRoot(),
        PolicyModule.forRoot(),
        AuthModule.forRoot(),
        FileModule.forRoot(),
        DatabaseModule.forRoot(),
        PaginationModule.forRoot(),
        QueueModule,
        FacebookModule.forRoot(),
        ComposioModule.forRoot(),
    ],
})
export class CommonModule {}
