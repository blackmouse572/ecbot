import { ENUM_ACCOUNT_STATUS } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager } from '@mikro-orm/postgresql';

describe('AccountRepository.findAllActiveWithAgent', () => {
    let repo: AccountRepository;

    beforeEach(() => {
        const em = {
            find: jest.fn().mockResolvedValue([]),
        } as unknown as EntityManager;
        repo = new AccountRepository(em);
    });

    it('only active, undeleted accounts with an agent attached', async () => {
        const spy = jest.spyOn(repo as any, 'find').mockResolvedValue([]);
        await repo.findAllActiveWithAgent();
        expect(spy).toHaveBeenCalledWith({
            status: ENUM_ACCOUNT_STATUS.ACTIVE,
            deletedAt: null,
            chatbot: { $ne: null },
        });
    });

    it('returns the result from find', async () => {
        const accounts = [{ id: 'a1' } as AccountEntity];
        jest.spyOn(repo as any, 'find').mockResolvedValue(accounts);
        const result = await repo.findAllActiveWithAgent();
        expect(result).toBe(accounts);
    });
});
