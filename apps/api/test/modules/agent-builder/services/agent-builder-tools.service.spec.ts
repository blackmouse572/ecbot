import { AgentBuilderToolsService } from '../../../../src/modules/agent-builder/services/agent-builder-tools.service';

const config = {
    get: (k: string) =>
        k === 'agentBuilder.suggestTtlMs' ? 86_400_000 : undefined,
} as any;
const USAGE = { inputTokens: 100, outputTokens: 20, totalTokens: 120 };

const CATALOG = [
    {
        slug: 'googlesheets',
        name: 'Google Sheets',
        description: 'Spreadsheets',
    },
    { slug: 'gmail', name: 'Gmail', description: 'Email' },
    {
        slug: 'googlecalendar',
        name: 'Google Calendar',
        description: 'Calendar',
    },
];
const ECCHO = [
    { slug: 'kiotviet', name: 'KiotViet', description: 'Retail POS' },
];

const INPUT = {
    businessType: 'ecommerce',
    goals: ['take_orders'],
    uses: 'KiotViet, file Excel',
};

function setup(
    o: {
        cached?: unknown;
        fail?: boolean;
        writeFail?: boolean;
        meter?: unknown;
        reasons?: string;
    } = {}
) {
    const aiDecision = {
        decide: jest.fn(async () => {
            if (o.fail) throw new Error('down');
            return {
                answers: {
                    gmail: { type: 'noul', noul: 0.7 },
                    googlecalendar: { type: 'noul', noul: 0.2 },
                },
                usage: USAGE,
                model: 'decisions',
            };
        }),
        write: jest.fn(async () => {
            if (o.writeFail) throw new Error('write down');
            return {
                text:
                    o.reasons ??
                    'kiotviet: Xem tồn kho và tạo đơn thật\ngmail: Gửi email xác nhận đơn',
                usage: USAGE,
                model: 'chat',
            };
        }),
    };
    const composio = {
        getToolkits: jest.fn(async () => ({
            items: CATALOG,
            total: CATALOG.length,
        })),
    };
    const eccho = {
        getToolkits: jest.fn(async () => ({ items: ECCHO, total: 1 })),
    };
    const cache = { get: jest.fn(async () => o.cached), set: jest.fn() };
    const service = new AgentBuilderToolsService(
        aiDecision as any,
        composio as any,
        eccho as any,
        cache as any,
        config,
        o.meter as any
    );
    return { service, aiDecision, cache };
}

describe('AgentBuilderToolsService.suggestTools', () => {
    it('puts the software the owner named first, then what the AI picked, with a line on each', async () => {
        const { service, cache } = setup();
        const out = await service.suggestTools('ws-1', INPUT, 'vi');
        expect(out.tools).toEqual([
            { slug: 'kiotviet', reason: 'Xem tồn kho và tạo đơn thật' },
            { slug: 'googlesheets', reason: '' },
            { slug: 'gmail', reason: 'Gửi email xác nhận đơn' },
        ]);
        expect(cache.set).toHaveBeenCalledWith(
            expect.stringContaining('agent-builder:tools:'),
            out,
            86_400_000
        );
    });

    it('asks only about toolkits the catalog has', async () => {
        const { service, aiDecision } = setup();
        await service.suggestTools('ws-1', INPUT, 'vi');
        const questions = (
            aiDecision.decide.mock.calls[0] as unknown[]
        )[1] as Record<string, unknown>;
        expect(Object.keys(questions).sort()).toEqual([
            'gmail',
            'googlecalendar',
            'googlesheets',
            'kiotviet',
        ]);
    });

    it('returns a cached answer without calling the AI', async () => {
        const cached = { tools: [{ slug: 'gmail', reason: 'x' }] };
        const { service, aiDecision } = setup({ cached });
        await expect(
            service.suggestTools('ws-1', INPUT, 'vi')
        ).resolves.toEqual(cached);
        expect(aiDecision.decide).not.toHaveBeenCalled();
    });

    it('falls back to the named tools and the jobs map when the AI fails, and caches nothing', async () => {
        const { service, cache } = setup({ fail: true });
        const out = await service.suggestTools('ws-1', INPUT, 'vi');
        expect(out.tools.map(t => t.slug)).toEqual([
            'kiotviet',
            'googlesheets',
        ]);
        expect(out.tools.every(t => t.reason === '')).toBe(true);
        expect(cache.set).not.toHaveBeenCalled();
    });

    it('keeps the picks without lines when writing them fails', async () => {
        const { service } = setup({ writeFail: true });
        const out = await service.suggestTools('ws-1', INPUT, 'vi');
        expect(out.tools.map(t => t.slug)).toEqual([
            'kiotviet',
            'googlesheets',
            'gmail',
        ]);
    });

    it('uses the fallback without calling the AI when the workspace is out of tokens', async () => {
        const meter = {
            check: jest.fn(async () => ({ allowed: false })),
            record: jest.fn(),
        };
        const { service, aiDecision } = setup({ meter });
        const out = await service.suggestTools('ws-1', INPUT, 'vi');
        expect(aiDecision.decide).not.toHaveBeenCalled();
        expect(out.tools.map(t => t.slug)).toEqual([
            'kiotviet',
            'googlesheets',
        ]);
    });

    it('meters both AI calls on the workspace', async () => {
        const meter = {
            check: jest.fn(async () => ({ allowed: true })),
            record: jest.fn(async () => undefined),
        };
        const { service } = setup({ meter });
        await service.suggestTools('ws-1', INPUT, 'vi');
        expect(meter.record).toHaveBeenCalledTimes(2);
        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({ workspaceId: 'ws-1', model: 'decisions' })
        );
        expect(meter.record).toHaveBeenCalledWith(
            expect.objectContaining({ workspaceId: 'ws-1', model: 'chat' })
        );
    });
});
