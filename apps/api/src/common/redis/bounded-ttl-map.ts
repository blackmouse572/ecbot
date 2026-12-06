/**
 * In-process key/value map with a per-entry TTL and a size cap, for Redis
 * fallbacks. When full, the oldest entry is dropped (a Map iterates in
 * insertion order), so a fallback can never grow without bound.
 */
export class BoundedTtlMap<V> {
    private readonly entries = new Map<
        string,
        { value: V; expiresAt?: number }
    >();

    constructor(private readonly maxEntries: number) {}

    get(key: string): V | undefined {
        const entry = this.entries.get(key);
        if (!entry) return undefined;
        if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
            this.entries.delete(key);
            return undefined;
        }
        return entry.value;
    }

    set(key: string, value: V, ttlMs?: number): void {
        this.entries.delete(key);
        if (this.entries.size >= this.maxEntries) {
            const oldest = this.entries.keys().next().value;
            if (oldest !== undefined) this.entries.delete(oldest);
        }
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
}
