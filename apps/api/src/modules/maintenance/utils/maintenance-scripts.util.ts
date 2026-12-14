import { Logger } from '@nestjs/common';
import { IMaintenanceScript } from '../interfaces/maintenance.interface';

const logger = new Logger('MaintenanceScripts');

/**
 * Core scripts first, then the overlay's. Two scripts with one key would
 * share a lock and one would never run, so boot stops instead.
 */
export function mergeMaintenanceScripts(
    core: IMaintenanceScript[],
    extra: IMaintenanceScript[] | undefined
): IMaintenanceScript[] {
    const scripts = [...core, ...(extra ?? [])];
    const seen = new Set<string>();
    for (const { key } of scripts) {
        if (seen.has(key)) {
            throw new Error(`Duplicate maintenance script key: ${key}`);
        }
        seen.add(key);
    }
    logger.log(`${extra?.length ?? 0} overlay maintenance scripts`);
    return scripts;
}
