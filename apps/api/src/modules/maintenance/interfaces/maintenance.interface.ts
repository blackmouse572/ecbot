import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';

/** What each script reports, e.g. `{ subscribed: 3, failed: 0 }`. */
export type IMaintenanceScriptCounts = Record<string, number>;

/**
 * A one-off data script. Every script must be safe to run again: a run cut
 * off by the request timeout is finished by pressing Run once more.
 */
export interface IMaintenanceScript {
    readonly key: ENUM_MAINTENANCE_SCRIPT;
    readonly supportsDryRun: boolean;
    run(dryRun: boolean): Promise<IMaintenanceScriptCounts>;
}

/** Stored as the activity `metadata` of each run. */
export interface IMaintenanceRunMetadata {
    script: ENUM_MAINTENANCE_SCRIPT;
    dryRun: boolean;
    counts?: IMaintenanceScriptCounts;
    error?: string;
}
