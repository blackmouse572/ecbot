export interface IBoundedTtlMapEntry<V> {
    value: V;
    /** Epoch ms; absent means the entry never expires. */
    expiresAt?: number;
}
