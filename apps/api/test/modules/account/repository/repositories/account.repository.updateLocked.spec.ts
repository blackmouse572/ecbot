import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager, LockMode } from '@mikro-orm/postgresql';

// Two writers of the same account's `config` (two Telegram channel updates,
// or one and a shop's choice) must not overwrite each other.
describe('AccountRepository.updateLocked', () => {
    function setup(row: object | null) {
        const tx = {
            findOne: jest.fn(async () => row),
            flush: jest.fn(async () => undefined),
        };
        const em = {
            fork: () => em,
            transactional: jest.fn(async (fn: (e: unknown) => unknown) =>
                fn(tx)
            ),
        };
        const repo = new AccountRepository(em as unknown as EntityManager);
        return { tx, em, repo };
    }

    it('reads the row locked for update inside a transaction, changes it and flushes', async () => {
        const row: any = { id: 'a1', config: {} };
        const { tx, em, repo } = setup(row);

        const out = await repo.updateLocked(
            { id: 'a1' },
            account => {
                account.config = { postChatId: '-1' };
            },
            'user-1'
        );

        expect(em.transactional).toHaveBeenCalledTimes(1);
        expect(tx.findOne).toHaveBeenCalledWith(
            AccountEntity,
            { id: 'a1' },
            { lockMode: LockMode.PESSIMISTIC_WRITE }
        );
        expect(tx.flush).toHaveBeenCalled();
        expect(out).toBe(row);
        expect(row).toMatchObject({
            config: { postChatId: '-1' },
            updatedBy: 'user-1',
        });
    });

    it('returns null and writes nothing when there is no such account', async () => {
        const { tx, repo } = setup(null);
        const update = jest.fn();

        expect(await repo.updateLocked({ id: 'x' }, update)).toBeNull();
        expect(update).not.toHaveBeenCalled();
        expect(tx.flush).not.toHaveBeenCalled();
    });
});
