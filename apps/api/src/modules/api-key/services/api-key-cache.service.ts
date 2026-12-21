import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cache } from 'cache-manager';
import {
    API_KEY_SHARED_CACHE_KEY_PREFIX,
    API_KEY_SHARED_CACHE_TTL_MS,
} from 'src/modules/api-key/constants/api-key.constant';
import { IApiKeyCached } from 'src/modules/api-key/interfaces/api-key-cache.interface';

/**
 * API keys shared across instances through the cache store (Redis, with an
 * in-process fallback while Redis is down), keyed by the public key. The guard
 * still checks the secret against `hash`, the active flag and the dates on
 * every request. ApiKeyService calls `forget` on every change to a key.
 *
 * A cache failure is a miss: the guard reads the database, as before.
 */
@Injectable()
export class ApiKeyCacheService {
    private readonly logger = new Logger(ApiKeyCacheService.name);

    constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

    async get(key: string): Promise<IApiKeyCached | undefined> {
        let found: IApiKeyCached | undefined;
        try {
            found = await this.cache.get<IApiKeyCached>(this.cacheKey(key));
        } catch (error: unknown) {
            this.logger.warn(`API key cache read failed: ${String(error)}`);
            return undefined;
        }
        if (!found) return undefined;

        // Stored as JSON, so the dates come back as strings.
        return {
            ...found,
            startDate: found.startDate ? new Date(found.startDate) : undefined,
            endDate: found.endDate ? new Date(found.endDate) : undefined,
        };
    }

    async set(apiKey: IApiKeyCached): Promise<void> {
        const value: IApiKeyCached = {
            id: apiKey.id,
            name: apiKey.name,
            key: apiKey.key,
            type: apiKey.type,
            hash: apiKey.hash,
            isActive: apiKey.isActive,
            startDate: apiKey.startDate,
            endDate: apiKey.endDate,
        };
        try {
            await this.cache.set(
                this.cacheKey(apiKey.key),
                value,
                API_KEY_SHARED_CACHE_TTL_MS
            );
        } catch (error: unknown) {
            this.logger.warn(`API key cache write failed: ${String(error)}`);
        }
    }

    async forget(key: string): Promise<void> {
        try {
            await this.cache.del(this.cacheKey(key));
        } catch (error: unknown) {
            this.logger.warn(`API key cache delete failed: ${String(error)}`);
        }
    }

    private cacheKey(key: string): string {
        return `${API_KEY_SHARED_CACHE_KEY_PREFIX}:${key}`;
    }
}
