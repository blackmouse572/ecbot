import { ChatbotSkillWorkspaceController } from '../../../../src/modules/skill/controllers/chatbot-skill.workspace.controller';

// The activity row keeps both names, so the log can say which skill was
// turned on or off, and for which agent.
describe('ChatbotSkillWorkspaceController activity', () => {
    const workspace = { id: 'workspace-1' } as any;
    const user = { id: 'user-1' } as any;
    const row = {
        id: 'cs-1',
        chatbot: { name: 'Mộc' },
        skill: { name: 'Đặt bàn' },
    };
    const names = {
        id: 's-1',
        name: 'Đặt bàn',
        skillId: 's-1',
        chatbotId: 'bot-1',
        chatbotName: 'Mộc',
    };
    const service = {
        attach: jest.fn().mockResolvedValue(row),
        setEnabled: jest.fn().mockResolvedValue(row),
        detach: jest.fn().mockResolvedValue(row),
    };
    const activity = { createByUserWithWorkspace: jest.fn() };
    const controller = new ChatbotSkillWorkspaceController(
        service as any,
        activity as any
    );

    beforeEach(() => activity.createByUserWithWorkspace.mockClear());

    const logged = () => activity.createByUserWithWorkspace.mock.calls[0][2];

    it('names the skill and agent on attach', async () => {
        await controller.attach(workspace, user, 'bot-1', 's-1', {});
        expect(logged()).toMatchObject({
            action: 'chatbot_skill_enable',
            metadata: names,
        });
    });

    it('names them when a skill is switched off', async () => {
        await controller.toggle(workspace, user, 'bot-1', 's-1', {
            enabled: false,
        });
        expect(logged()).toMatchObject({
            action: 'chatbot_skill_disable',
            metadata: { ...names, enabled: false },
        });
    });

    it('names them on detach', async () => {
        await controller.detach(workspace, user, 'bot-1', 's-1');
        expect(logged()).toMatchObject({
            action: 'chatbot_skill_disable',
            metadata: names,
        });
    });
});
