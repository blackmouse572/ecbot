import { ToolInvocationRepository } from '../../../../src/modules/tool/repository/repositories/tool-invocation.repository';

// The agent runs endpoint trusts this predicate: the route guard covers the
// workspace, not the chatbot id in the path.
describe('ToolInvocationRepository.findPageByChatbotId', () => {
    it('only finds runs of an agent in the given workspace', async () => {
        const repo = new ToolInvocationRepository({} as any);
        const findAndCount = jest
            .spyOn(repo as any, 'findAndCount')
            .mockResolvedValue([[], 0]);

        await expect(
            repo.findPageByChatbotId('cb-other', 'ws-1', {
                limit: 20,
                offset: 0,
            })
        ).resolves.toEqual([[], 0]);

        expect(findAndCount).toHaveBeenCalledWith(
            { chatbot: { id: 'cb-other', workspace: { id: 'ws-1' } } },
            { orderBy: { createdAt: 'desc' }, limit: 20, offset: 0 }
        );
    });
});
