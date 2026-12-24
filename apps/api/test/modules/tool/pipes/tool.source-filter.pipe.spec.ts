import { ToolSourceFilterPipe } from '../../../../src/modules/tool/pipes/tool.source-filter.pipe';

describe('ToolSourceFilterPipe', () => {
    const pipe = new ToolSourceFilterPipe();

    it('leaves the list unfiltered without a known source', () => {
        expect(pipe.transform(undefined)).toBeUndefined();
        expect(pipe.transform('')).toBeUndefined();
        expect(pipe.transform('SOMETHING')).toBeUndefined();
    });

    it('keeps the app store tools for READY', () => {
        expect(pipe.transform('READY')).toEqual({
            mcpProvider: { $in: ['COMPOSIO', 'ECCHO'] },
        });
    });

    it('keeps HTTP tools and own MCP servers for CUSTOM, beside a search $or', () => {
        expect(pipe.transform('CUSTOM')).toEqual({
            $and: [
                {
                    $or: [
                        { mcpProvider: null },
                        { mcpProvider: { $nin: ['COMPOSIO', 'ECCHO'] } },
                    ],
                },
            ],
        });
    });
});
