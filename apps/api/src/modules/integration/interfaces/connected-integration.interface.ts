export interface IConnectedIntegration {
    name: string;
    externalId?: string;
    /** Plain here; the caller envelope-encrypts it before saving. */
    credential: Record<string, string>;
    config: Record<string, unknown>;
}
