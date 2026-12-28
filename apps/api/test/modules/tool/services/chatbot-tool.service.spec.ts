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
        isChatbotInWorkspace: jest.fn(),
    };
    const mockToolRepo: any = {
        findOneInWorkspace: jest.fn(),
    };

    beforeEach(async () => {
        jest.clearAllMocks();
        mockChatbotToolRepo.isChatbotInWorkspace.mockResolvedValue(true);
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
                    promptTokens: expect.any(Number),
                },
            ]);
        });

        // Each action the agent has on is sent with every message, so the
        // agent page warns when a tool's share gets big enough to slow replies.
        it('estimates the prompt tokens of the actions this agent has on, not of the whole toolkit', async () => {
            const action = (name: string, destructive = false) => ({
                name,
                description: 'x'.repeat(400),
                inputSchema: { type: 'object' },
                destructive,
            });
            const discoveredActions = [
                action('GMAIL_SEND_EMAIL'),
                action('GMAIL_FETCH_EMAILS'),
                action('GMAIL_LIST_THREADS'),
                action('GMAIL_DELETE_MESSAGE', true),
            ];
            const mcpRow = (enabledActions: string[] | null) => ({
                enabledActions,
                tool: {
                    id: 't-3',
                    kind: 'MCP',
                    displayName: 'Gmail',
                    status: ENUM_TOOL_STATUS.ACTIVE,
                    discoveredActions,
                },
            });
            mockChatbotToolRepo.findEnabledByChatbotIdAnyWorkspace.mockResolvedValue(
                [mcpRow(null), mcpRow(['GMAIL_SEND_EMAIL'])]
            );

            const [allSafe, one] = await svc.listByChatbotAnyWorkspace('cb-1');

            // null = every action but the destructive one.
            expect(allSafe.promptTokens).toBeGreaterThan(300);
            expect(one.promptTokens).toBeGreaterThan(100);
            expect(allSafe.promptTokens).toBeGreaterThan(
                one.promptTokens * 2.5
            );
            expect(allSafe.promptTokens).toBeLessThan(one.promptTokens * 3.5);
        });

        it('counts nothing for a tool an admin revoked, which the agent no longer gets', async () => {
            mockChatbotToolRepo.findEnabledByChatbotIdAnyWorkspace.mockResolvedValue(
                [
                    {
                        enabledActions: null,
                        tool: {
                            id: 't-5',
                            kind: 'MCP',
                            displayName: 'Gmail',
                            status: ENUM_TOOL_STATUS.REVOKED,
                            discoveredActions: [
                                {
                                    name: 'GMAIL_SEND_EMAIL',
                                    description: 'x'.repeat(400),
                                    inputSchema: {},
                                },
                            ],
                        },
                    },
                ]
            );

            const [row] = await svc.listByChatbotAnyWorkspace('cb-1');

            expect(row.promptTokens).toBe(0);
        });

        it('counts an HTTP tool by its own description and input schema', async () => {
            mockChatbotToolRepo.findEnabledByChatbotIdAnyWorkspace.mockResolvedValue(
                [
                    {
                        enabledActions: null,
                        tool: {
                            id: 't-4',
                            kind: 'HTTP',
                            slug: 'check-order',
                            displayName: 'Kiểm tra đơn',
                            description: 'y'.repeat(800),
                            status: ENUM_TOOL_STATUS.ACTIVE,
                            httpInputSchema: { type: 'object' },
                        },
                    },
                ]
            );

            const [row] = await svc.listByChatbotAnyWorkspace('cb-1');

            expect(row.promptTokens).toBeGreaterThanOrEqual(200);
            expect(row.promptTokens).toBeLessThan(260);
        });

        // The agent page shows a marketplace tool's logo, so the list names
        // its toolkit; the rest of the source (account ids) stays out.
        it('names the toolkit of a marketplace tool, and nothing else of its source', async () => {
            mockChatbotToolRepo.findEnabledByChatbotIdAnyWorkspace.mockResolvedValue(
                [
                    {
                        enabledActions: null,
                        tool: {
                            id: 't-2',
                            kind: 'MCP',
                            displayName: 'Google Sheets',
                            status: ENUM_TOOL_STATUS.NEEDS_REAUTH,
                            source: {
                                kind: 'COMPOSIO',
                                toolkit: 'googlesheets',
                                connectedAccountId: 'ca-1',
                                authConfigId: 'ac-1',
                            },
                        },
                    },
                ]
            );

            const [row] = await svc.listByChatbotAnyWorkspace('cb-1');

            expect(row.toolkit).toBe('googlesheets');
            expect(JSON.stringify(row)).not.toContain('ca-1');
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

    // The route's workspace guard covers the workspace, not the chatbot id in
    // the path: a member must not link their tool to another workspace's agent.
    describe('a chatbot from another workspace', () => {
        beforeEach(() => {
            mockToolRepo.findOneInWorkspace.mockResolvedValue({
                id: 't-1',
                status: ENUM_TOOL_STATUS.ACTIVE,
            });
            mockChatbotToolRepo.findOneByChatbotAndTool.mockResolvedValue(
                Object.assign(new ChatbotToolEntity(), { enabled: true })
            );
            mockChatbotToolRepo.isChatbotInWorkspace.mockResolvedValue(false);
        });

        it('cannot get the tool turned on', async () => {
            await expect(
                svc.enable('ws-1', 'cb-other', 't-1', {})
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(
                mockChatbotToolRepo.isChatbotInWorkspace
            ).toHaveBeenCalledWith('cb-other', 'ws-1');
            expect(mockChatbotToolRepo.create).not.toHaveBeenCalled();
            expect(mockEm.flush).not.toHaveBeenCalled();
        });

        it('cannot get the tool turned off', async () => {
            await expect(
                svc.disable('ws-1', 'cb-other', 't-1')
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(mockEm.removeAndFlush).not.toHaveBeenCalled();
        });

        it('cannot have its actions changed', async () => {
            await expect(
                svc.updateActions('ws-1', 'cb-other', 't-1', {
                    enabledActions: ['x'],
                })
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(mockEm.flush).not.toHaveBeenCalled();
        });
    });
});
