jest.unmock('@app/modules/user/repository/entities/user.entity');

import { MikroORM, wrap } from '@mikro-orm/postgresql';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// A raw entity returned from a controller serializes through MikroORM's
// toJSON, and so does any entity it embeds (owner, createdBy, account, ...).
// #821 leaked password hashes and MFA secrets that way. Every property whose
// name says it holds a credential must be `hidden: true`, so no response can
// carry it even when a controller forgets to map to a DTO.
// `hash` covers stored key hashes (API keys, client credentials); `auth` is
// the Web Push auth secret.
const SECRET_NAME =
    /password|salt|secret|token|otp|recoverycode|apikey|privatekey|credential|hash|^auth$/i;

// A numeric property whose name says it counts or limits something (LLM
// token counts, caps, quotas, failed-attempt counters) holds no credential.
// Both checks are needed: a numeric `otp` or `pin` must still be hidden.
const COUNTER_NAME =
    /attempt|quota|cap|usage|balance|amount|count|tokens$|usedinperiod/i;
const NUMERIC_TYPES = new Set([
    'number',
    'bigint',
    'decimal',
    'numeric',
    'int',
    'integer',
    'smallint',
    'tinyint',
    'mediumint',
    'float',
    'double',
    'real',
]);

function isCounter(prop: { name: string; type: string; runtimeType: string }) {
    return (
        COUNTER_NAME.test(prop.name) &&
        (NUMERIC_TYPES.has(prop.runtimeType) ||
            NUMERIC_TYPES.has(String(prop.type).toLowerCase()))
    );
}

// Other properties that match the name but hold no credential. Say why.
const NOT_SECRETS: Record<string, string> = {
    'AccountEntity.tokenExpiresAt': 'expiry time of the platform token',
    'UserEntity.passwordCreated': 'date the password was set',
    'UserEntity.passwordExpired': 'date the password expires',
};

function entityFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entityFiles(path);
        return entry.name.endsWith('.entity.ts') ? [path] : [];
    });
}

describe('entity secrets', () => {
    let orm: MikroORM;

    beforeAll(() => {
        const entities = entityFiles(join(__dirname, '../../src')).flatMap(
            file =>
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

    function credentialProps() {
        return Object.values(orm.getMetadata().getAll()).flatMap(meta =>
            Object.values(meta.properties)
                .filter(
                    prop =>
                        SECRET_NAME.test(prop.name) &&
                        prop.kind === 'scalar' &&
                        !isCounter(prop) &&
                        !NOT_SECRETS[`${meta.className}.${prop.name}`]
                )
                .map(prop => ({ meta, prop }))
        );
    }

    it('discovers the entities it guards', () => {
        // Without this, a discovery that finds nothing passes vacuously.
        const metadata = orm.getMetadata().getAll();
        expect(Object.keys(metadata).length).toBeGreaterThan(50);
        expect(
            orm.getMetadata().find('ResetPasswordEntity')?.properties.otp
        ).toMatchObject({ hidden: true });
    });

    it('hides every property named like a credential', () => {
        const exposed = credentialProps()
            .filter(({ prop }) => !prop.hidden)
            .map(({ meta, prop }) => `${meta.className}.${prop.name}`);

        expect(exposed).toEqual([]);
    });

    it('leaves credentials out of the serialized entity', () => {
        const em = orm.em.fork();
        const leaked = credentialProps().flatMap(({ meta, prop }) => {
            const entity = em
                .getEntityFactory()
                .create(
                    meta.className,
                    { [prop.name]: 'sentinel' },
                    { newEntity: true }
                );

            const json = wrap(entity).toJSON() as Record<string, unknown>;

            return prop.name in json ? [`${meta.className}.${prop.name}`] : [];
        });

        expect(credentialProps().length).toBeGreaterThan(10);
        expect(leaked).toEqual([]);
    });
});
