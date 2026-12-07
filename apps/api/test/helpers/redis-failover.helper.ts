import { RedisFailoverService } from '@app/common/redis/redis-failover.service';

/**
 * A real RedisFailoverService. `up = false` starts it inside a skip window,
 * as after a failed Redis call, so every call answers from its fallback
 * without touching Redis.
 */
export function redisFailover(up = true): RedisFailoverService {
    const failover = new RedisFailoverService();
    if (!up) {
        Object.assign(failover, { skipUntil: Number.MAX_SAFE_INTEGER });
    }
    return failover;
}
