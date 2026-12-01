import { CustomerTagClassifierAdminController } from 'src/modules/customer/controllers/customer-tag-classifier.admin.controller';

describe('CustomerTagClassifierAdminController', () => {
    const classifierService = { rerunSince: jest.fn() };
    const controller = new CustomerTagClassifierAdminController(
        classifierService as any
    );

    it('reruns the classifier since the given date and says how many it queued', async () => {
        classifierService.rerunSince.mockResolvedValue(32);
        const since = new Date('2026-11-24T00:00:00Z');

        const result = await controller.rerun({ since });

        expect(classifierService.rerunSince).toHaveBeenCalledWith(since);
        expect(result).toEqual({ data: { queued: 32 } });
    });
});
