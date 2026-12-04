import { ConversationRepository } from '../../../../src/modules/conversation/repository/repositories/conversation.repository';

describe('ConversationRepository.deleteByAccount', () => {
    const run = async (deleted: { id: string }[]) => {
        const execute = jest.fn(async (sql: string, _params: unknown[]) =>
            sql.includes('RETURNING') ? deleted : []
        );
        const tem = { execute } as any;
        const repo = new ConversationRepository({} as any);
        const ids = await repo.deleteByAccount('acc-1', tem);
        return { ids, execute };
    };

    it('returns the ids of the deleted conversations', async () => {
        const { ids } = await run([{ id: 'c1' }, { id: 'c2' }]);

        expect(ids).toEqual(['c1', 'c2']);
    });

    // A subquery on account_id keeps one parameter however many
    // conversations the channel has, and catches rows created mid-delete.
    it('binds only the account id, never a list of conversation ids', async () => {
        const { execute } = await run([]);

        for (const [, params] of execute.mock.calls) {
            expect(params).toEqual(['acc-1']);
        }
    });

    it('clears order links and deletes every child row before the conversations', async () => {
        const { execute } = await run([]);
        const sqls = execute.mock.calls.map(([sql]) => sql as string);
        const at = (re: RegExp) => sqls.findIndex(s => re.test(s));

        expect(at(/^update "orders" set "conversation_id" = null/i)).toBe(0);
        for (const table of [
            'tool_invocations',
            'conversation_activities',
            'followups',
            'conversation_reads',
            'messages',
        ]) {
            const i = at(new RegExp(`^delete from "${table}"`, 'i'));
            expect(i).toBeGreaterThan(0);
            expect(i).toBeLessThan(at(/^delete from "conversations"/i));
        }
        expect(sqls.at(-1)).toMatch(
            /^delete from "conversations".*returning "id"/is
        );
    });
});
