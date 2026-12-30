import {
    ENUM_AGENT_LEARN_RUN_STATUS as S,
    ENUM_AGENT_LEARN_STEP,
} from 'src/modules/agent-learn/enums/agent-learn.enum';
import { AgentLearnRunRepository } from 'src/modules/agent-learn/repository/repositories/agent-learn-run.repository';

type Row = {
    id: string;
    status: S;
    startedAt?: Date | null;
    deletedAt?: Date | null;
};

// Reads the filter the way Postgres would for the operators claimForJob uses
// (equality, null, $lt, $or), so each branch is checked against a real row.
function matches(row: Row, where: Record<string, any>): boolean {
    return Object.entries(where).every(([key, cond]) => {
        if (key === '$or')
            return (cond as Record<string, any>[]).some(c => matches(row, c));
        const value = (row as Record<string, any>)[key] ?? null;
        if (cond && typeof cond === 'object' && '$lt' in cond)
            return value !== null && value < cond.$lt;
        return value === cond;
    });
}

describe('AgentLearnRunRepository.claimForJob', () => {
    const staleBefore = new Date('2026-12-30T02:00:00.000Z');

    async function claim(row: Row) {
        const nativeUpdate = jest.fn(
            async (_entity: unknown, where: Record<string, any>) =>
                matches(row, where) ? 1 : 0
        );
        const repo = new AgentLearnRunRepository({ nativeUpdate } as any);
        const claimed = await repo.claimForJob(row.id, staleBefore);
        return { claimed, set: (nativeUpdate.mock.calls[0] as any[])[2] };
    }

    it('takes a queued run and marks it running at the read step', async () => {
        const { claimed, set } = await claim({ id: 'r1', status: S.QUEUED });
        expect(claimed).toBe(true);
        expect(set).toEqual({
            status: S.RUNNING,
            step: ENUM_AGENT_LEARN_STEP.READ,
            startedAt: expect.any(Date),
        });
    });

    it('leaves a run another delivery is still working on', async () => {
        const { claimed } = await claim({
            id: 'r1',
            status: S.RUNNING,
            startedAt: new Date('2026-12-30T02:05:00.000Z'),
        });
        expect(claimed).toBe(false);
    });

    it('takes back a running run whose worker died before staleBefore', async () => {
        const { claimed } = await claim({
            id: 'r1',
            status: S.RUNNING,
            startedAt: new Date('2026-12-30T01:30:00.000Z'),
        });
        expect(claimed).toBe(true);
    });

    it.each([S.DONE, S.FAILED, S.CANCELLED])(
        'never takes a %s run',
        async status => {
            const { claimed } = await claim({ id: 'r1', status });
            expect(claimed).toBe(false);
        }
    );

    it('never takes a deleted run', async () => {
        const { claimed } = await claim({
            id: 'r1',
            status: S.QUEUED,
            deletedAt: new Date('2026-12-30T01:00:00.000Z'),
        });
        expect(claimed).toBe(false);
    });

    it('only touches the run it was asked for', async () => {
        const nativeUpdate = jest.fn(async () => 0);
        const repo = new AgentLearnRunRepository({ nativeUpdate } as any);
        await repo.claimForJob('r1', staleBefore);
        expect((nativeUpdate.mock.calls[0] as any[])[1].id).toBe('r1');
    });
});

describe('AgentLearnRunRepository.findOpen', () => {
    it('hides a draft that has a live agent, but not one whose agent was deleted', async () => {
        const find = jest.fn(async () => []);
        const repo = new AgentLearnRunRepository({} as any);
        (repo as any).find = find;
        await repo.findOpen('ws-1');
        expect((find.mock.calls[0] as any[])[0]).toMatchObject({
            workspace: 'ws-1',
            deletedAt: null,
            $or: [{ chatbot: null }, { chatbot: { deletedAt: { $ne: null } } }],
        });
    });
});
