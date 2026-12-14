import { BoundedTtlMap } from '@app/common/redis/bounded-ttl-map';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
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
    // Used while Redis is failing; covers this instance only.
    private readonly inMemoryLocks: BoundedTtlMap<true>;

    constructor(
        @Inject(MAINTENANCE_SCRIPTS)
        private readonly scripts: IMaintenanceScript[],
        private readonly activityService: ActivityService,
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {
        this.inMemoryLocks = new BoundedTtlMap<true>(scripts.length);
    }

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
        key: string,
        options: IDatabaseFindAllOptions
    ): Promise<IMaintenanceRunPage> {
        this.script(key);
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
        key: string,
        dryRun: boolean,
        user: UserEntity
    ): Promise<MaintenanceRunResponseDto> {
        const script = this.script(key);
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

    /** The script with this key, core or overlay; 404 for any other key. */
    private script(key: string): IMaintenanceScript {
        const script = this.scripts.find(s => s.key === key);
        if (!script) {
            throw new NotFoundException({
                statusCode: ENUM_MAINTENANCE_STATUS_CODE_ERROR.NOT_FOUND,
                message: 'maintenance.error.notFound',
            });
        }
        return script;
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

    private async lock(key: string, userId: string): Promise<boolean> {
        // While Redis is failing, this instance's lock still stops a double
        // click, which is the common case.
        return this.failover.run(
            async () =>
                (await this.redis.client.set(
                    `${MAINTENANCE_LOCK_KEY_PREFIX}:${key}`,
                    userId,
                    'EX',
                    MAINTENANCE_LOCK_TTL_SECONDS,
                    'NX'
                )) === 'OK',
            () => {
                if (this.inMemoryLocks.get(key)) return false;
                this.inMemoryLocks.set(
                    key,
                    true,
                    MAINTENANCE_LOCK_TTL_SECONDS * 1000
                );
                return true;
            }
        );
    }

    private async unlock(key: string): Promise<void> {
        // Held here only when Redis was failing at lock time.
        if (this.inMemoryLocks.delete(key)) return;

        await this.failover.run(
            async () => {
                await this.redis.client.del(
                    `${MAINTENANCE_LOCK_KEY_PREFIX}:${key}`
                );
            },
            () => undefined
        );
    }
}
