import { NotFoundException } from '@nestjs/common';
import { CustomerAdminController } from 'src/modules/customer/controllers/customer.admin.controller';

describe('CustomerAdminController batchDelete', () => {
    const workspace = { id: 'w1' };
    const customerAdminService = {
        findWorkspaceOf: jest.fn(async (id: string) =>
            id === 'missing' ? null : workspace
        ),
    };
    const erasureService = {
        erase: jest.fn(async (id: string) => {
            if (id === 'gone') {
                throw new NotFoundException({
                    message: 'customer.error.notFound',
                    statusCode: 404,
                });
            }
            return { id };
        }),
    };
    const controller = new CustomerAdminController(
        customerAdminService as any,
        {} as any,
        erasureService as any
    );
    const user: any = { id: 'admin-1' };

    it("erases each customer in their own workspace, like the app's delete", async () => {
        const res = await controller.batchDelete(
            { ids: ['c1', 'missing', 'gone'] },
            user
        );

        expect(erasureService.erase).toHaveBeenCalledWith(
            'c1',
            workspace,
            user
        );
        expect(erasureService.erase).not.toHaveBeenCalledWith(
            'missing',
            expect.anything(),
            expect.anything()
        );
        expect(res.data).toEqual({
            succeeded: ['c1'],
            failed: [
                { id: 'missing', reason: 'customer.error.notFound' },
                { id: 'gone', reason: 'customer.error.notFound' },
            ],
        });
    });
});
