import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisConnectionProvider } from './redis-connection.provider';
import { RedisCooldownService } from './redis-cooldown.service';
import {
    ENUM_REDIS_FAILOVER_CLIENT,
    REDIS_FAILOVER_CACHE,
} from './redis-failover.constant';
import { RedisFailoverService } from './redis-failover.service';
import { RedisFailoverValueStore } from './redis-failover-value.store';

/**
 * Global so any module can inject RedisFailoverService or
 * RedisConnectionProvider without importing this one directly (same
 * pattern as ConfigModule.forRoot({ isGlobal: true })).
 */
@Global()
@Module({
    imports: [ConfigModule],
    providers: [
        // A factory, so Nest does not try to inject the client name.
        {
            provide: RedisFailoverService,
            useFactory: () =>
                new RedisFailoverService(ENUM_REDIS_FAILOVER_CLIENT.QUEUE),
        },
        // The cache store's own state, so session lookups can tell a missing
        // key from a cache that is failing.
        {
            provide: REDIS_FAILOVER_CACHE,
            useFactory: () =>
                new RedisFailoverService(ENUM_REDIS_FAILOVER_CLIENT.CACHE),
        },
        RedisFailoverValueStore,
        RedisConnectionProvider,
        RedisCooldownService,
    ],
    exports: [
        RedisFailoverService,
        REDIS_FAILOVER_CACHE,
        RedisFailoverValueStore,
        RedisConnectionProvider,
        RedisCooldownService,
    ],
})
export class RedisModule {}
