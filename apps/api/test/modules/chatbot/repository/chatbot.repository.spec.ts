import { ENUM_CHATBOT_STATUS } from 'src/modules/chatbot/enums/chatbot.enum';
import { ChatbotRepository } from 'src/modules/chatbot/repository/repositories/chatbot.repository';

type Agent = {
    timezone: string;
    status: ENUM_CHATBOT_STATUS;
    deletedAt: Date | null;
    createdAt: number;
};

/** A repository whose find() filters an in-memory list like the database. */
function repositoryWith(agents: Agent[]) {
    const repository = new ChatbotRepository({} as any);
    const find = jest
        .spyOn(repository, 'find')
        .mockImplementation(async (filter: any, options: any) => {
            const rows = agents
                .filter(a => filter.deletedAt !== null || a.deletedAt === null)
                .filter(a => !filter.status || a.status === filter.status)
                .sort((a, b) => a.createdAt - b.createdAt);
            return rows.slice(0, options?.limit ?? rows.length) as any;
        });
    return { repository, find };
}

describe('ChatbotRepository.findClockAgent', () => {
    const { ACTIVE, INACTIVE } = ENUM_CHATBOT_STATUS;

    // Soft delete keeps status ACTIVE, so the deleted agent must be filtered.
    it('takes the oldest live active agent, never a deleted one', async () => {
        const { repository } = repositoryWith([
            {
                timezone: 'Asia/Kuala_Lumpur',
                status: ACTIVE,
                deletedAt: new Date(),
                createdAt: 1,
            },
            {
                timezone: 'Asia/Jakarta',
                status: INACTIVE,
                deletedAt: null,
                createdAt: 2,
            },
            {
                timezone: 'Asia/Ho_Chi_Minh',
                status: ACTIVE,
                deletedAt: null,
                createdAt: 3,
            },
        ]);

        await expect(repository.findClockAgent('ws1')).resolves.toMatchObject({
            timezone: 'Asia/Ho_Chi_Minh',
        });
    });

    it('falls back to the oldest live agent when none is active', async () => {
        const { repository } = repositoryWith([
            {
                timezone: 'Asia/Jakarta',
                status: INACTIVE,
                deletedAt: null,
                createdAt: 2,
            },
        ]);

        await expect(repository.findClockAgent('ws1')).resolves.toMatchObject({
            timezone: 'Asia/Jakarta',
        });
    });

    it('is null for a workspace with no live agent', async () => {
        const { repository } = repositoryWith([]);

        await expect(repository.findClockAgent('ws1')).resolves.toBeNull();
    });
});
