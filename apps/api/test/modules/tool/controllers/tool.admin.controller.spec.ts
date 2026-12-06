import {
    BadRequestException,
    ConflictException,
    ParseUUIDPipe,
} from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { ToolAdminController } from 'src/modules/tool/controllers/tool.admin.controller';
import { ENUM_TOOL_STATUS } from 'src/modules/tool/enums/tool-status.enum';

describe('ToolAdminController', () => {
    const tool = {
        id: 't-1',
        slug: 'orders',
        status: ENUM_TOOL_STATUS.REVOKED,
    };
    const toolService: any = {
        inactivate: jest.fn(),
        activate: jest.fn(),
        softDeleteAny: jest.fn(),
    };
    const activityService: any = { createByUser: jest.fn() };
    const chatbotToolService: any = { listByChatbotAnyWorkspace: jest.fn() };
    const controller = new ToolAdminController(
        toolService,
        {} as any,
        activityService,
        chatbotToolService
    );

    beforeEach(() => jest.clearAllMocks());

    it('logs an inactivation', async () => {
        toolService.inactivate.mockResolvedValue({ tool, changed: true });
        const res = await controller.inactivate({} as any, 't-1');
        expect(res).toEqual({ data: { id: 't-1' } });
        expect(activityService.createByUser).toHaveBeenCalledTimes(1);
    });

    // #253 review: turning off a tool that is already off changes nothing.
    it('writes no activity entry when the tool was already off', async () => {
        toolService.inactivate.mockResolvedValue({ tool, changed: false });
        const res = await controller.inactivate({} as any, 't-1');
        expect(res).toEqual({ data: { id: 't-1' } });
        expect(activityService.createByUser).not.toHaveBeenCalled();
    });

    it("lists an agent's enabled tools, from any workspace", async () => {
        const rows = [{ id: 't-1', name: 'Orders' }];
        chatbotToolService.listByChatbotAnyWorkspace.mockResolvedValue(rows);
        const res = await controller.listForChatbot('cb-1');
        expect(
            chatbotToolService.listByChatbotAnyWorkspace
        ).toHaveBeenCalledWith('cb-1');
        expect(res).toEqual({ data: rows });
    });

    it('takes only a UUID as the chatbot id', () => {
        const args = Reflect.getMetadata(
            ROUTE_ARGS_METADATA,
            ToolAdminController,
            'listForChatbot'
        );
        const param: any = Object.values(args).find(
            (arg: any) => arg.data === 'chatbotId'
        );
        expect(param.pipes).toContain(ParseUUIDPipe);
    });

    // A malformed id would otherwise reach Postgres and come back as a 500.
    it.each(['get', 'activate', 'inactivate', 'delete'] as const)(
        '%s takes only a UUID as the tool id',
        handlerName => {
            const args = Reflect.getMetadata(
                ROUTE_ARGS_METADATA,
                ToolAdminController,
                handlerName
            );
            const param: any = Object.values(args).find(
                (arg: any) => arg.data === 'toolId'
            );
            expect(param.pipes).toContain(ParseUUIDPipe);
        }
    );

    describe('batch actions', () => {
        const user: any = { id: 'admin-1' };

        it('turns tools off and logs only the ones that changed', async () => {
            toolService.inactivate
                .mockResolvedValueOnce({ tool, changed: true })
                .mockResolvedValueOnce({ tool, changed: false });

            const res = await controller.batchStatus(
                { ids: ['t-1', 't-2'], active: false },
                user
            );

            expect(toolService.inactivate).toHaveBeenCalledTimes(2);
            expect(activityService.createByUser).toHaveBeenCalledTimes(1);
            expect(res.data).toEqual({ succeeded: ['t-1', 't-2'], failed: [] });
        });

        it('turns tools back on, reporting ones that were not turned off', async () => {
            toolService.activate
                .mockResolvedValueOnce(tool)
                .mockRejectedValueOnce(
                    new BadRequestException('tool.activate.error.notInactive')
                );

            const res = await controller.batchStatus(
                { ids: ['t-1', 't-2'], active: true },
                user
            );

            expect(res.data).toEqual({
                succeeded: ['t-1'],
                failed: [
                    { id: 't-2', reason: 'tool.activate.error.notInactive' },
                ],
            });
        });

        it('deletes tools, skipping ones an agent still uses', async () => {
            toolService.softDeleteAny
                .mockResolvedValueOnce(tool)
                .mockRejectedValueOnce(
                    new ConflictException('tool.delete.error.referenced')
                );

            const res = await controller.batchDelete(
                { ids: ['t-1', 't-2'] },
                user
            );

            expect(activityService.createByUser).toHaveBeenCalledTimes(1);
            expect(res.data).toEqual({
                succeeded: ['t-1'],
                failed: [{ id: 't-2', reason: 'tool.delete.error.referenced' }],
            });
        });
    });
});
