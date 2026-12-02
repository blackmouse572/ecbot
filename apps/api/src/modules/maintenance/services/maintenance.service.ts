import { REDIS_AVAILABLE } from '@app/common/redis/redis-availability.provider';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    Logger,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { IDatabaseFindAllOptions } from '@app/common/database/interfaces/database.interface';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from 'src/common/pagination/enums/pagination.enum';
import { ENUM_ACTIVITY_ACTION } from 'src/modules/activity/enums/activity.enum';
import { ActivityEntity } from 'src/modules/activity/repository/entities/activity.entity';
import { ActivityService } from 'src/modules/activity/services/activity.service';
import { ENUM_POLICY_SUBJECT } from 'src/modules/policy/enums/policy.enum';
import { UserEntity } from 'src/modules/user/repository/entities/user.entity';
import {
    MAINTENANCE_LAST_RUN_LOOKBACK,
    MAINTENANCE_LOCK_KEY_PREFIX,
    MAINTENANCE_LOCK_TTL_SECONDS,
    MAINTENANCE_SCRIPTS,
} from '../constants/maintenance.constant';
import { MaintenanceRunResponseDto } from '../dtos/response/maintenance.run.response.dto';
import { MaintenanceScriptListResponseDto } from '../dtos/response/maintenance.script-list.response.dto';
import { ENUM_MAINTENANCE_SCRIPT } from '../enums/maintenance.enum';
import { ENUM_MAINTENANCE_STATUS_CODE_ERROR } from '../enums/maintenance.status-code.enum';
import {
    IMaintenanceRunMetadata,
    IMaintenanceRunPage,
    IMaintenanceScript,
} from '../interfaces/maintenance.interface';

/**
 * Runs the one-off data scripts from Admin, one at a time per script, and
 * keeps each run as an activity (subject UTILITIES), which is also where the
 * list reads each script's last run from.
 */
@Injectable()
export class MaintenanceService {
    private readonly logger = new Logger(MaintenanceService.name);
    // Used when Redis is unreachable (at boot or at lock time); covers this
    // instance only.
    private readonly inMemoryLocks = new Set<string>();

    constructor(
        @Inject(MAINTENANCE_SCRIPTS)
        private readonly scripts: IMaintenanceScript[],
        private readonly activityService: ActivityService,
        private readonly redis: RedisConnectionProvider,
        @Inject(REDIS_AVAILABLE)
        private readonly redisAvailable: boolean
    ) {}

    async list(): Promise<MaintenanceScriptListResponseDto[]> {
        const runs = await this.activityService.findAll(
            {
                action: ENUM_ACTIVITY_ACTION.MANAGE,
                subject: ENUM_POLICY_SUBJECT.UTILITIES,
            },
            {
                order: { createdAt: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC },
                limit: MAINTENANCE_LAST_RUN_LOOKBACK,
            }
        );

        return this.scripts.map(script => {
            const last = runs.find(
                run =>
                    (run.metadata as IMaintenanceRunMetadata | undefined)
                        ?.script === script.key
            );

            return plainToInstance(
                MaintenanceScriptListResponseDto,
                {
                    key: script.key,
                    supportsDryRun: script.supportsDryRun,
                    lastRun: last ? this.mapRun(last) : undefined,
                },
                { excludeExtraneousValues: true }
            );
        });
    }

    async listRuns(
        key: ENUM_MAINTENANCE_SCRIPT,
        options: IDatabaseFindAllOptions
    ): Promise<IMaintenanceRunPage> {
        const find = {
            action: ENUM_ACTIVITY_ACTION.MANAGE,
            subject: ENUM_POLICY_SUBJECT.UTILITIES,
            metadata: { script: key },
        };
        const [activities, total] = await Promise.all([
            this.activityService.findAll(find, options),
            this.activityService.getTotal(find),
        ]);

        return { runs: activities.map(a => this.mapRun(a)), total };
    }

    async run(
        key: ENUM_MAINTENANCE_SCRIPT,
        dryRun: boolean,
        user: UserEntity
    ): Promise<MaintenanceRunResponseDto> {
        // SAFETY: the controller's ParseEnumPipe only lets known keys through.
        const script = this.scripts.find(s => s.key === key)!;
        if (dryRun && !script.supportsDryRun) {
            throw new BadRequestException({
                statusCode:
                    ENUM_MAINTENANCE_STATUS_CODE_ERROR.DRY_RUN_NOT_SUPPORTED,
                message: 'maintenance.error.dryRunNotSupported',
            });
        }
        if (!(await this.lock(key, user.id))) {
            throw new ConflictException({
                statusCode: ENUM_MAINTENANCE_STATUS_CODE_ERROR.RUNNING,
                message: 'maintenance.error.running',
            });
        }

        try {
            const counts = await script.run(dryRun);
            const activity = await this.log(user, {
                script: key,
                dryRun,
                counts,
            });

            return this.mapRun(activity);
        } catch (err: unknown) {
            await this.log(user, {
                script: key,
                dryRun,
                error: err instanceof Error ? err.message : String(err),
            });
            throw err;
        } finally {
            // A failed unlock must not replace the run's own result; the lock
            // then expires with its TTL.
            await this.unlock(key).catch((err: unknown) =>
                this.logger.error(
                    `maintenance lock for ${key} not freed`,
                    err instanceof Error ? err.message : String(err)
                )
            );
        }
    }

    private log(
        user: UserEntity,
        metadata: IMaintenanceRunMetadata
    ): Promise<ActivityEntity> {
        return this.activityService.createByUser(user, {
            action: ENUM_ACTIVITY_ACTION.MANAGE,
            subject: ENUM_POLICY_SUBJECT.UTILITIES,
            metadata: { ...metadata },
        });
    }

    private mapRun(activity: ActivityEntity): MaintenanceRunResponseDto {
        const metadata = activity.metadata as IMaintenanceRunMetadata;

        return plainToInstance(
            MaintenanceRunResponseDto,
            {
                ...metadata,
                ranAt: activity.createdAt,
                ranBy: activity.by,
            },
            { excludeExtraneousValues: true }
        );
    }

    private async lock(
        key: ENUM_MAINTENANCE_SCRIPT,
        userId: string
    ): Promise<boolean> {
        if (this.redisAvailable) {
            try {
                const result = await this.redis.client.set(
                    `${MAINTENANCE_LOCK_KEY_PREFIX}:${key}`,
                    userId,
                    'EX',
                    MAINTENANCE_LOCK_TTL_SECONDS,
                    'NX'
                );
                return result === 'OK';
            } catch (err: unknown) {
                // Redis went down after boot: this instance's lock still
                // stops a double click, which is the common case.
                this.logger.warn(
                    `maintenance lock on Redis failed, using in-memory: ${
                        err instanceof Error ? err.message : String(err)
                    }`
                );
            }
        }

        if (this.inMemoryLocks.has(key)) return false;
        this.inMemoryLocks.add(key);
        return true;
    }

    private async unlock(key: ENUM_MAINTENANCE_SCRIPT): Promise<void> {
        // Held here only when Redis was unavailable or failed at lock time.
        if (this.inMemoryLocks.delete(key) || !this.redisAvailable) return;

        await this.redis.client.del(`${MAINTENANCE_LOCK_KEY_PREFIX}:${key}`);
    }
}
