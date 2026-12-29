jest.unmock('@app/modules/user/repository/entities/user.entity');

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MikroORM } from '@mikro-orm/postgresql';
import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { EntityManager } from '@mikro-orm/postgresql';

// The learn run lists a workspace's channels with this; populating a property
// AccountEntity doesn't have fails every call at query time, which mocked
// specs never see. Check the populate paths against the real metadata.
function entityFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entityFiles(path);
        return entry.name.endsWith('.entity.ts') ? [path] : [];
    });
}

describe('AccountRepository workspace lists', () => {
    let orm: MikroORM;

    beforeAll(() => {
        const entities = entityFiles(
            join(__dirname, '../../../../../src')
        ).flatMap(file =>
            Object.values(jest.requireActual(file) as object).filter(
                value => typeof value === 'function'
            )
        );
        orm = MikroORM.initSync({
            entities: entities as any,
            dbName: 'unused',
            connect: false,
        } as any);
    }, 30000);

    afterAll(() => orm.close());

    it.each(['findByWorkspace', 'findActiveByWorkspace'] as const)(
        '%s populates only relations the account has',
        async method => {
            const repo = new AccountRepository({} as EntityManager);
            const find = jest.spyOn(repo as any, 'find').mockResolvedValue([]);

            await repo[method]('ws-1');

            const { populate } = find.mock.calls[0][1] as {
                populate: string[];
            };
            const props = orm.getMetadata().get('AccountEntity').properties;
            for (const path of populate) {
                expect(props).toHaveProperty(path);
            }
        }
    );
});
