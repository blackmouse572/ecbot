import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { OrderSettingsService } from 'src/modules/order/services/order-settings.service';

describe('OrderSettingsService', () => {
    const workspaceId = 'w1';

    const repository = {
        findOne: jest.fn(),
        create: jest.fn(),
        save: jest.fn(),
        getEntityManager: () => ({
            getReference: (_: unknown, id: string) => ({ id }),
        }),
    };

    const service = new OrderSettingsService(repository as any);

    beforeEach(() => {
        jest.clearAllMocks();
        repository.create.mockImplementation(async data => ({
            enabled: true,
            codePrefix: 'DH',
            codeSeq: 0,
            ...data,
        }));
        repository.save.mockImplementation(async e => e);
    });

    it('reads the defaults before the shop saves anything', async () => {
        repository.findOne.mockResolvedValue(null);
        expect(await service.get(workspaceId)).toEqual({
            enabled: true,
            codePrefix: 'DH',
            nextCode: 'DH-0001',
        });
    });

    it('shows the next code from the saved prefix and number', async () => {
        repository.findOne.mockResolvedValue({
            enabled: false,
            codePrefix: 'LUMI',
            codeSeq: 41,
        });
        expect(await service.get(workspaceId)).toEqual({
            enabled: false,
            codePrefix: 'LUMI',
            nextCode: 'LUMI-0042',
        });
    });

    it('makes the row on the first save, prefix in capitals', async () => {
        repository.findOne.mockResolvedValue(null);

        const saved = await service.update(workspaceId, {
            enabled: false,
            codePrefix: 'lumi',
        });

        expect(repository.create.mock.calls[0][0]).toMatchObject({
            enabled: false,
            codePrefix: 'LUMI',
        });
        expect(saved.nextCode).toBe('LUMI-0001');
    });

    it('changes only what was sent on a saved row', async () => {
        repository.findOne.mockResolvedValue({
            enabled: true,
            codePrefix: 'LUMI',
            codeSeq: 7,
        });
        const saved = await service.update(workspaceId, { enabled: false });
        expect(saved).toEqual({
            enabled: false,
            codePrefix: 'LUMI',
            nextCode: 'LUMI-0008',
        });
    });

    it('saves onto the row another first save made at the same time', async () => {
        repository.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({
            enabled: true,
            codePrefix: 'DH',
            codeSeq: 3,
        });
        repository.create.mockRejectedValue(
            new UniqueConstraintViolationException(new Error('dup'))
        );
        const saved = await service.update(workspaceId, { enabled: false });
        expect(saved.enabled).toBe(false);
        expect(saved.nextCode).toBe('DH-0004');
    });

    it('reads whether order management is on', async () => {
        repository.findOne.mockResolvedValue(null);
        expect(await service.isEnabled(workspaceId)).toBe(true);
        repository.findOne.mockResolvedValue({ enabled: false });
        expect(await service.isEnabled(workspaceId)).toBe(false);
    });
});
