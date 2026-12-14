import { MaintenanceRunResponseDto } from '../dtos/response/maintenance.run.response.dto';
import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';

/** What each script reports, e.g. `{ subscribed: 3, failed: 0 }`. */
export type IMaintenanceScriptCounts = Record<string, number>;

/**
 * A one-off data script. Every script must be safe to run again: a run cut
 * off by the request timeout is finished by pressing Run once more.
 */
export interface IMaintenanceScript {
    /** URL key: an ENUM_MAINTENANCE_SCRIPT value, or an overlay's own. */
    readonly key: ENUM_MAINTENANCE_SCRIPT | string;
    readonly supportsDryRun: boolean;
    run(dryRun: boolean): Promise<IMaintenanceScriptCounts>;
}

/** Stored as the activity `metadata` of each run. */
export interface IMaintenanceRunMetadata {
    script: ENUM_MAINTENANCE_SCRIPT | string;
    dryRun: boolean;
    counts?: IMaintenanceScriptCounts;
    error?: string;
}

/** One page of a script's runs, newest first, and how many it has in all. */
export interface IMaintenanceRunPage {
    runs: MaintenanceRunResponseDto[];
    total: number;
}

export interface IMaintenanceAccountWebhookResubscribeCounts extends IMaintenanceScriptCounts {
    subscribed: number;
    failed: number;
}

export interface IMaintenanceAccountTokenReencryptCounts extends IMaintenanceScriptCounts {
    legacy: number;
    plaintext: number;
    alreadyEnveloped: number;
}

export interface IMaintenanceRagPrivateBucketCounts extends IMaintenanceScriptCounts {
    moved: number;
    failed: number;
}

export interface IMaintenanceBuiltinSkillCounts extends IMaintenanceScriptCounts {
    created: number;
    updated: number;
    skipped: number;
}
