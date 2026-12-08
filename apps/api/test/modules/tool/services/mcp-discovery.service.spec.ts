import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HelperEgressService } from 'src/common/helper/services/helper.egress.service';
import { HelperEncryptionService } from 'src/common/helper/services/helper.encryption.service';
import { McpDiscoveryService } from 'src/modules/tool/services/mcp-discovery.service';
import { ENUM_TOOL_KIND } from 'src/modules/tool/enums/tool-kind.enum';
import { ToolEntity } from 'src/modules/tool/repository/entities/tool.entity';
import { MCP_DISCOVERY_TIMEOUT_MS } from 'src/modules/tool/constants/tool.constant';

jest.mock('@modelcontextprotocol/sdk/client/index.js', () => {
    const connect = jest.fn();
    const listTools = jest.fn();
    const close = jest.fn();
    const Client = jest.fn().mockImplementation(() => ({
        connect,
        listTools,
        close,
    }));
    return {
        Client,
        __mocks: { Client, connect, listTools, close },
    };
});

jest.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => {
    const StreamableHTTPClientTransport = jest
        .fn()
        .mockImplementation((url: URL, opts: unknown) => ({
            __url: url,
            __opts: opts,
        }));
    return {
        StreamableHTTPClientTransport,
        __mocks: { StreamableHTTPClientTransport },
    };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const clientMocks = (
    require('@modelcontextprotocol/sdk/client/index.js') as any
).__mocks as {
    Client: jest.Mock;
    connect: jest.Mock;
    listTools: jest.Mock;
    close: jest.Mock;
};
const transportMocks = (
    require('@modelcontextprotocol/sdk/client/streamableHttp.js') as any
).__mocks as { StreamableHTTPClientTransport: jest.Mock };
/* eslint-enable @typescript-eslint/no-require-imports */

function makeTool(overrides: Partial<ToolEntity> = {}): ToolEntity {
    return {
        kind: ENUM_TOOL_KIND.MCP,
        mcpServerUrl: 'https://mcp.example.com/sse',
        ...overrides,
    } as ToolEntity;
}

describe('McpDiscoveryService', () => {
    let svc: McpDiscoveryService;
    const mockEnc: any = {
        envelopeDecrypt: jest.fn((v: string) => `plain:${v}`),
    };
    const mockCfg: any = {
        get: jest.fn(),
    };

    beforeEach(async () => {
        jest.clearAllMocks();
        const mod = await Test.createTestingModule({
            providers: [
                McpDiscoveryService,
                { provide: HelperEncryptionService, useValue: mockEnc },
                { provide: ConfigService, useValue: mockCfg },
                HelperEgressService,
            ],
        }).compile();
        svc = mod.get(McpDiscoveryService);
    });

    it('discover returns actions mapped to { name, description, inputSchema }', async () => {
        clientMocks.listTools.mockResolvedValue({
            tools: [
                {
                    name: 'sendEmail',
                    description: 'Send an email',
                    inputSchema: {
                        type: 'object',
                        properties: { to: { type: 'string' } },
                    },
                },
                { name: 'noDesc', inputSchema: { type: 'object' } },
            ],
        });

        const actions = await svc.discover(makeTool());

        expect(actions).toEqual([
            {
                name: 'sendEmail',
                description: 'Send an email',
                inputSchema: {
                    type: 'object',
                    properties: { to: { type: 'string' } },
                },
                destructive: false,
            },
            {
                name: 'noDesc',
                description: '',
                inputSchema: { type: 'object' },
                destructive: false,
            },
        ]);
    });

    // #247 review: a slow or hostile server must not hold the request open.
    it('gives up on a server that never answers', async () => {
        jest.useFakeTimers();
        try {
            clientMocks.listTools.mockReturnValue(new Promise(() => {}));

            const pending = svc.discover(makeTool());
            const assertion = expect(pending).rejects.toThrow(/timed out/i);
            await jest.advanceTimersByTimeAsync(MCP_DISCOVERY_TIMEOUT_MS);

            await assertion;
        } finally {
            jest.useRealTimers();
        }
    });

    // #177: the server's annotations are not stored, so the flag is decided
    // at discovery.
    it('discover flags actions the server marks destructive', async () => {
        clientMocks.listTools.mockResolvedValue({
            tools: [
                {
                    name: 'sync_orders',
                    inputSchema: { type: 'object' },
                    annotations: { destructiveHint: true },
                },
                {
                    name: 'delete_all_orders',
                    description: 'Dangerous operation, cannot be undone',
                    inputSchema: { type: 'object' },
                },
            ],
        });

        const actions = await svc.discover(makeTool());

        expect(actions.map(a => a.destructive)).toEqual([true, true]);
    });

    it('sets bearer Authorization header in transport requestInit when mcpAuth.type === "bearer"', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });
        const tool = makeTool({
            mcpAuth: { type: 'bearer' },
            mcpCredential: 'enc-token',
        });

        await svc.discover(tool);

        expect(mockEnc.envelopeDecrypt).toHaveBeenCalledWith('enc-token');
        expect(
            transportMocks.StreamableHTTPClientTransport
        ).toHaveBeenCalledTimes(1);
        const [, opts] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((opts as any).requestInit.headers).toEqual({
            Authorization: 'Bearer plain:enc-token',
        });
    });

    it('sets api_key header using configured paramName', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });
        const tool = makeTool({
            mcpAuth: {
                type: 'api_key',
                placement: 'header',
                paramName: 'X-My-Key',
            },
            mcpCredential: 'enc-key',
        });

        await svc.discover(tool);

        const [, opts] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((opts as any).requestInit.headers).toEqual({
            'X-My-Key': 'plain:enc-key',
        });
    });

    it('defaults api_key header name to X-API-Key when paramName missing', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });
        const tool = makeTool({
            mcpAuth: { type: 'api_key' },
            mcpCredential: 'enc-key',
        });

        await svc.discover(tool);

        const [, opts] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((opts as any).requestInit.headers).toEqual({
            'X-API-Key': 'plain:enc-key',
        });
    });

    it('sends an api_key as a URL query parameter when placement is query', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });
        const tool = makeTool({
            mcpServerUrl: 'https://mcp.example.com/mcp?region=vn',
            mcpAuth: { type: 'api_key', placement: 'query', paramName: 'key' },
            mcpCredential: 'enc-key',
        });

        await svc.discover(tool);

        const [url, opts] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((url as URL).searchParams.get('key')).toBe('plain:enc-key');
        expect((url as URL).searchParams.get('region')).toBe('vn');
        expect((opts as any).requestInit.headers).toEqual({});
        expect(tool.mcpServerUrl).toBe('https://mcp.example.com/mcp?region=vn');
    });

    it('defaults the query parameter name to api_key', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });
        const tool = makeTool({
            mcpAuth: { type: 'api_key', placement: 'query' },
            mcpCredential: 'enc-key',
        });

        await svc.discover(tool);

        const [url] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((url as URL).searchParams.get('api_key')).toBe('plain:enc-key');
    });

    it('keeps the query key on later requests to the same server, like an SSE message endpoint', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });
        const egress = (svc as any).egress as HelperEgressService;
        const egressFetch = jest
            .spyOn(egress, 'fetch')
            .mockResolvedValue(new Response('ok'));
        await svc.discover(
            makeTool({
                mcpAuth: {
                    type: 'api_key',
                    placement: 'query',
                    paramName: 'key',
                },
                mcpCredential: 'enc-key',
            })
        );
        const [, opts] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        const transportFetch = (opts as any).fetch as typeof fetch;

        await transportFetch(
            new URL('https://mcp.example.com/messages?session_id=s1')
        );
        await transportFetch('https://other.example.com/hook');

        const sent = egressFetch.mock.calls.map(([u]) => new URL(String(u)));
        expect(sent[0].searchParams.get('key')).toBe('plain:enc-key');
        expect(sent[0].searchParams.get('session_id')).toBe('s1');
        expect(sent[1].searchParams.has('key')).toBe(false);
    });

    it('omits Authorization header when mcpAuth.type === "none" or undefined', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });

        await svc.discover(makeTool({ mcpAuth: { type: 'none' } }));
        const [, opts1] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((opts1 as any).requestInit.headers).toEqual({});

        transportMocks.StreamableHTTPClientTransport.mockClear();
        await svc.discover(makeTool());
        const [, opts2] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect((opts2 as any).requestInit.headers).toEqual({});
    });

    it('closes the client even if listTools throws', async () => {
        clientMocks.listTools.mockRejectedValue(new Error('boom'));

        await expect(svc.discover(makeTool())).rejects.toThrow('boom');
        expect(clientMocks.close).toHaveBeenCalledTimes(1);
    });

    it('throws when tool.mcpServerUrl is missing', async () => {
        const tool = makeTool({ mcpServerUrl: undefined });
        await expect(svc.discover(tool)).rejects.toThrow(/mcpServerUrl/);
    });

    it('passes a bound egress-guard fetch to the transport options', async () => {
        clientMocks.listTools.mockResolvedValue({ tools: [] });

        await svc.discover(makeTool());

        const [, opts] =
            transportMocks.StreamableHTTPClientTransport.mock.calls[0];
        expect(typeof (opts as any).fetch).toBe('function');
    });
});
