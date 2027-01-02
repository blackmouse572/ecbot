import { registerAs } from '@nestjs/config';

export default registerAs('queue', (): Record<string, any> => ({
    /**
     * `cloud-tasks` or `inline`. Unset: Cloud Tasks when a GCP project or
     * the emulator is set, else inline (jobs run in-process, lost on restart).
     */
    driver:
        process.env.QUEUE_DRIVER ||
        (process.env.CLOUD_TASKS_PROJECT_ID ||
        process.env.CLOUD_TASKS_EMULATOR_HOST
            ? 'cloud-tasks'
            : 'inline'),
}));
