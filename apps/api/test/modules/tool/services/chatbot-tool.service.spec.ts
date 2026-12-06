import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ChatbotToolService } from 'src/modules/tool/services/chatbot-tool.service';
import { ChatbotToolRepository } from 'src/modules/tool/repository/repositories/chatbot-tool.repository';
import { ToolRepository } from 'src/modules/tool/repository/repositories/tool.repository';
import { ChatbotToolEntity } from 'src/modules/tool/repository/entities/chatbot-tool.entity';
import { ENUM_TOOL_STATUS } from 'src/modules/tool/enums/tool-status.enum';
import { ChatbotCacheService } from 'src/modules/ai-cache/services/chatbot-cache.service';

describe('ChatbotToolService', () => {
    let svc: ChatbotToolService;

    const mockEm = {
        persistAndFlush: jest.fn(),
        flush: jest.fn(),
        removeAndFlush: jest.fn(),
        // enable() builds chatbot/tool refs via em.getReference on create.
        getReference: jest.fn((_cls: any, id: string) => ({ id })),
    };
    const mockChatbotToolRepo: any = {
        getEntityManager: () => mockEm,
        create: jest.fn(data => Object.assign(new ChatbotToolEntity(), data)),
        findOneByChatbotAndTool: jest.fn(),
        findEnabledByChatbotIdAnyWorkspace: jest.fn(),
    };
    const mockToolRepo: any = {
        findOneInWorkspace: jest.fn(),
    };

    beforeEach(async () => {
        jest.clearAllMocks();
        const mod = await Test.createTestingModule({
            providers: [
                ChatbotToolService,
                {
                    provide: ChatbotToolRepository,
                    useValue: mockChatbotToolRepo,
                },
                { provide: ToolRepository, useValue: mockToolRepo },
                {
                    provide: ChatbotCacheService,
                    useValue: { invalidate: jest.fn() },
                },
            ],
        }).compile();
        svc = mod.get(ChatbotToolService);
    });

    describe('listByChatbotAnyWorkspace', () => {
        it('maps the enabled tools of a chatbot for the admin page', async () => {
            mockChatbotToolRepo.findEnabledByChatbotIdAnyWorkspace.mockResolvedValue(
                [
                    {
                        enabledActions: null,
                        tool: {
                            id: 't-1',
                            kind: 'HTTP',
                            displayName: 'Orders',
                            description: 'Look up an order',
                            status: ENUM_TOOL_STATUS.ACTIVE,
                            credentials: 'secret',
                        },
                    },
                ]
            );

            const rows = await svc.listByChatbotAnyWorkspace('cb-1');

            expect(
                mockChatbotToolRepo.findEnabledByChatbotIdAnyWorkspace
            ).toHaveBeenCalledWith('cb-1');
            expect(rows).toEqual([
                {
                    id: 't-1',
                    kind: 'HTTP',
                    name: 'Orders',
                    description: 'Look up an order',
                    status: ENUM_TOOL_STATUS.ACTIVE,
                    enabledActions: null,
                },
            ]);
        });
    });

    describe('enable', () => {
        it('creates a new ChatbotToolEntity when no row exists', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(null);

            const result = await svc.enable('ws-1', 'cb-1', 't-1', {
                enabledActions: ['a', 'b'],
            });

            expect(mockChatbotToolRepo.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    enabled: true,
                    enabledActions: ['a', 'b'],
                })
            );
            expect(mockEm.persistAndFlush).toHaveBeenCalled();
            expect(result.row?.enabled).toBe(true);
            expect(result.row?.enabledActions).toEqual(['a', 'b']);
            expect(result.toolName).toBe('Orders');
        });

        it('flips enabled back to true on existing disabled row; re-applies actions from dto', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            const existing = Object.assign(new ChatbotToolEntity(), {
                enabled: false,
                enabledActions: ['old'],
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(
                existing
            );

            const result = await svc.enable('ws-1', 'cb-1', 't-1', {
                enabledActions: ['new'],
            });

            expect(result.row?.enabled).toBe(true);
            expect(result.row?.enabledActions).toEqual(['new']);
            expect(mockEm.flush).toHaveBeenCalled();
            expect(mockChatbotToolRepo.create).not.toHaveBeenCalled();
        });

        it('preserves existing enabledActions when dto.enabledActions is undefined', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            const existing = Object.assign(new ChatbotToolEntity(), {
                enabled: false,
                enabledActions: ['preserved'],
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(
                existing
            );

            const result = await svc.enable('ws-1', 'cb-1', 't-1', {});

            expect(result.row?.enabled).toBe(true);
            expect(result.row?.enabledActions).toEqual(['preserved']);
        });

        it("throws NotFound when tool doesn't exist in the workspace", async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue(null);

            await expect(
                svc.enable('ws-1', 'cb-1', 't-1', {})
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });

    describe('disable', () => {
        it('removes the chatbot-tool row', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            const existing = Object.assign(new ChatbotToolEntity(), {
                enabled: true,
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(
                existing
            );

            const result = await svc.disable('ws-1', 'cb-1', 't-1');

            expect(mockEm.removeAndFlush).toHaveBeenCalledWith(existing);
            expect(result.toolName).toBe('Orders');
        });

        it('throws NotFound when no row exists', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(null);

            await expect(
                svc.disable('ws-1', 'cb-1', 't-1')
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        it('throws NotFound when tool is not in workspace', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue(null);

            await expect(
                svc.disable('ws-1', 'cb-1', 't-1')
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });

    describe('updateActions', () => {
        it('replaces enabledActions on the existing row', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            const existing = Object.assign(new ChatbotToolEntity(), {
                enabledActions: ['old'],
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(
                existing
            );

            const result = await svc.updateActions('ws-1', 'cb-1', 't-1', {
                enabledActions: ['x', 'y'],
            });

            expect(result.row?.enabledActions).toEqual(['x', 'y']);
            expect(mockEm.flush).toHaveBeenCalled();
        });

        it('throws NotFound when no row exists', async () => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                displayName: 'Orders',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(null);

            await expect(
                svc.updateActions('ws-1', 'cb-1', 't-1', {
                    enabledActions: ['x'],
                })
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });
});
