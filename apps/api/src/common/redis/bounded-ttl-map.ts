import { IBoundedTtlMapEntry } from './interfaces/bounded-ttl-map.interface';

/**
 * In-process key/value map with a per-entry TTL and a size cap, for Redis
 * fallbacks. Expired entries are dropped on read; when the map is full,
 * expired entries are purged first and then the oldest entry goes (a Map
 * iterates in insertion order), so a fallback never grows without bound.
 * A TTL of 0 or none means no expiry, as in Keyv.
 */
export class BoundedTtlMap<V> {
    private readonly entries = new Map<string, IBoundedTtlMapEntry<V>>();

    constructor(private readonly maxEntries: number) {}

    get(key: string): V | undefined {
        const entry = this.entries.get(key);
        if (!entry) return undefined;

        if (this.expired(entry, Date.now())) {
            this.entries.delete(key);
            return undefined;
        }

        return entry.value;
    }

    set(key: string, value: V, ttlMs?: number): void {
        this.entries.delete(key);
        if (this.entries.size >= this.maxEntries) this.evict();

        this.entries.set(key, {
            value,
            expiresAt: ttlMs ? Date.now() + ttlMs : undefined,
        });
    }

    delete(key: string): boolean {
        return this.entries.delete(key);
    }

    clear(): void {
        this.entries.clear();
    }

    private evict(): void {
        const now = Date.now();
        for (const [key, entry] of this.entries) {
            if (this.expired(entry, now)) this.entries.delete(key);
        }
        if (this.entries.size < this.maxEntries) return;

        const oldest = this.entries.keys().next().value;
        if (oldest !== undefined) this.entries.delete(oldest);
    }

    private expired(entry: IBoundedTtlMapEntry<V>, now: number): boolean {
        return entry.expiresAt !== undefined && entry.expiresAt <= now;
    }
}
