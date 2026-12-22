import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ApiKeyXApiKeyCloudTasksGuard } from '../../../src/modules/api-key/guards/x-api-key/api-key.x-api-key.cloud-tasks.guard';
import {
    REQUEST_CUSTOM_TIMEOUT_META_KEY,
    REQUEST_CUSTOM_TIMEOUT_VALUE_META_KEY,
    REQUEST_VALIDATION_PIPE_OPTIONS,
} from '../../../src/common/request/constants/request.constant';
import {
    ENUM_HISTORY_IMPORT_PROCESS,
    HISTORY_IMPORT_QUEUE,
} from '../../../src/modules/platform/constants/history-import.constant';
import { HistoryImportTaskController } from '../../../src/modules/platform/controllers/history-import.task.controller';
import { HistoryImportTaskDto } from '../../../src/modules/platform/dtos/history-import.task.dto';

// The body CloudTasksQueueClient.enqueue() builds: { jobName, ...payload }.
const body = {
    jobName: ENUM_HISTORY_IMPORT_PROCESS.RUN_CHUNK,
    historyImportId: '6f0b3c1e-2d4a-4b8e-9c1f-0a2b3c4d5e6f',
};

const productionValidation = {
    whitelist: REQUEST_VALIDATION_PIPE_OPTIONS.whitelist,
    forbidNonWhitelisted: REQUEST_VALIDATION_PIPE_OPTIONS.forbidNonWhitelisted,
    forbidUnknownValues: REQUEST_VALIDATION_PIPE_OPTIONS.forbidUnknownValues,
};

describe('HistoryImportTaskController', () => {
    const historyImport = { runChunk: jest.fn() };
    let controller: HistoryImportTaskController;

    beforeEach(() => {
        jest.clearAllMocks();
        historyImport.runChunk.mockResolvedValue(undefined);
        controller = new HistoryImportTaskController(historyImport as any);
    });

    it('advances an old-message import by one chunk', async () => {
        const dto = plainToInstance(HistoryImportTaskDto, body);
        expect(await validate(dto, productionValidation)).toEqual([]);

        await expect(controller.handle(dto)).resolves.toEqual({});

        expect(historyImport.runChunk).toHaveBeenCalledWith(
            body.historyImportId
        );
    });

    it('propagates a failed chunk so Cloud Tasks retries it', async () => {
        const error = new Error('chunk failed');
        historyImport.runChunk.mockRejectedValue(error);

        await expect(
            controller.handle(plainToInstance(HistoryImportTaskDto, body))
        ).rejects.toBe(error);
    });

    it('mounts on the path CloudTasksQueueClient targets for its own queue', () => {
        expect(
            Reflect.getMetadata(
                'path',
                HistoryImportTaskController.prototype.handle
            )
        ).toBe(`/${HISTORY_IMPORT_QUEUE}`);
        expect(HISTORY_IMPORT_QUEUE).not.toBe('inbound-event');
    });

    it('accepts only the Cloud Tasks key', () => {
        const guards = Reflect.getMetadata(
            GUARDS_METADATA,
            HistoryImportTaskController.prototype.handle
        );

        expect(guards).toContain(ApiKeyXApiKeyCloudTasksGuard);
    });

    it('gives a chunk the same time budget as an inbound event', () => {
        const handler = HistoryImportTaskController.prototype.handle;

        expect(
            Reflect.getMetadata(REQUEST_CUSTOM_TIMEOUT_META_KEY, handler)
        ).toBe(true);
        expect(
            Reflect.getMetadata(REQUEST_CUSTOM_TIMEOUT_VALUE_META_KEY, handler)
        ).toBe('300s');
    });

    it('rejects a body without an import id or with an unknown jobName', async () => {
        for (const payload of [
            { jobName: ENUM_HISTORY_IMPORT_PROCESS.RUN_CHUNK },
            { ...body, jobName: 'other' },
        ]) {
            const errors = await validate(
                plainToInstance(HistoryImportTaskDto, payload),
                { forbidUnknownValues: true }
            );
            expect(errors.length).toBeGreaterThan(0);
        }
    });
});
