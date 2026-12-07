import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { Injectable } from '@nestjs/common';
import {
    HealthIndicatorResult,
    HealthIndicatorService,
} from '@nestjs/terminus';

/**
 * Pings Redis over the shared RedisConnectionProvider client (no extra
 * connection), through RedisFailoverService like every other Redis call.
 *
 * A failed or skipped ping reports up in `fallback` mode rather than down:
 * every Redis use answers from its fallback while Redis is failing, so the
 * instance still serves traffic, and marking it not-ready would only block
 * rolling deploys during an outage. A reply other than PONG is still down:
 * Redis answered, so that is not an outage the fallbacks cover.
 */
@Injectable()
export class HealthRedisIndicator {
    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService,
        private readonly healthIndicatorService: HealthIndicatorService
    ) {}

    async isHealthy(key: string): Promise<HealthIndicatorResult> {
        const indicator = this.healthIndicatorService.check(key);
        const pong = await this.failover.run(
            () => this.redis.client.ping(),
            () => null
        );
        if (pong === null) return indicator.up({ mode: 'fallback' });
        if (pong !== 'PONG') {
            return indicator.down(
                `HealthRedisIndicator Failed - unexpected ping reply: ${pong}`
            );
        }

        return indicator.up();
    }
}
