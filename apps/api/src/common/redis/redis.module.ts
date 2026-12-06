import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisConnectionProvider } from './redis-connection.provider';
import { RedisCooldownService } from './redis-cooldown.service';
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
        RedisFailoverService,
        RedisFailoverValueStore,
        RedisConnectionProvider,
        RedisCooldownService,
    ],
    exports: [
        RedisFailoverService,
        RedisFailoverValueStore,
        RedisConnectionProvider,
        RedisCooldownService,
    ],
})
export class RedisModule {}
