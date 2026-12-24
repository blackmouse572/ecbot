import { ChatbotSkillRepository } from '../../../../src/modules/skill/repository/repositories/chatbot-skill.repository';

describe('ChatbotSkillRepository.countChatbotsBySkills', () => {
    const buildRepo = (execute: jest.Mock): ChatbotSkillRepository => {
        const em = { getConnection: () => ({ execute }) } as any;
        return new ChatbotSkillRepository(em);
    };

    it('returns an empty map for no skills without hitting the DB', async () => {
        const execute = jest.fn();

        const counts = await buildRepo(execute).countChatbotsBySkills(
            'ws-1',
            []
        );

        expect(counts.size).toBe(0);
        expect(execute).not.toHaveBeenCalled();
    });

    it('counts only live agents with the skill turned on', async () => {
        const execute = jest.fn().mockResolvedValue([]);

        await buildRepo(execute).countChatbotsBySkills('ws-1', ['s1', 's2']);

        const [sql, bindings] = execute.mock.calls[0];
        expect(sql).toContain('COUNT(DISTINCT link.chatbot_id)');
        expect(sql).toContain('JOIN chatbots ON chatbots.id = link.chatbot_id');
        expect(sql).toContain('link.skill_id IN (?)');
        expect(sql).toContain('AND link.enabled');
        expect(sql).toContain('AND NOT link.deleted');
        expect(sql).toContain('AND chatbots.deleted_at IS NULL');
        expect(sql).toContain('GROUP BY link.skill_id');
        expect(bindings).toEqual([['s1', 's2'], 'ws-1']);
    });

    // The detail page's usage list (findBySkillId) is scoped to the
    // workspace, so the list's count must be too.
    it("counts only the workspace's own agents", async () => {
        const execute = jest.fn().mockResolvedValue([]);

        await buildRepo(execute).countChatbotsBySkills('ws-1', ['s1']);

        const [sql, bindings] = execute.mock.calls[0];
        expect(sql).toContain('AND chatbots.workspace_id = ?');
        expect(bindings[1]).toBe('ws-1');
    });

    it('turns the string counts Postgres returns into numbers', async () => {
        const execute = jest
            .fn()
            .mockResolvedValue([{ id: 's1', chatbot_count: '2' }]);

        const counts = await buildRepo(execute).countChatbotsBySkills('ws-1', [
            's1',
            's2',
        ]);

        expect(counts.get('s1')).toBe(2);
        expect(counts.has('s2')).toBe(false);
    });
});
