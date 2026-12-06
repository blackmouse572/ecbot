export interface IAccountChannelUsage {
    /** Connected channels, inactive ones included. */
    used: number;
    /** null means unlimited. */
    limit: number | null;
}
