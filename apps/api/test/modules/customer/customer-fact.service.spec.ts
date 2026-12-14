import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CUSTOMER_FACT_MAX } from '../../../src/modules/customer/constants/customer-fact.constant';
import {
    ENUM_CUSTOMER_FACT_KIND as KIND,
    ENUM_CUSTOMER_FACT_SOURCE as SOURCE,
} from '../../../src/modules/customer/enums/customer-fact.enum';
import { CustomerFactEntity } from '../../../src/modules/customer/repository/entities/customer-fact.entity';
import { CustomerFactService } from '../../../src/modules/customer/services/customer-fact.service';

// "Ghi nhớ": what the shop remembers about a customer. Repositories are
// in-memory fakes.

function fact(
    id: string,
    over: Partial<CustomerFactEntity> = {}
): CustomerFactEntity {
    return Object.assign(new CustomerFactEntity(), {
        id,
        workspace: { id: 'w1' },
        customer: { id: 'c1' },
        kind: KIND.PREFERENCE,
        text: 'Thích ít đường',
        source: SOURCE.CLASSIFIER,
        deleted: false,
        createdAt: new Date('2026-12-01T00:00:00Z'),
        ...over,
    }) as CustomerFactEntity;
}

function makeHarness(rows: CustomerFactEntity[] = []) {
    const customers: Record<string, string> = { c1: 'w1', c2: 'w1' };
    const matches = (f: CustomerFactEntity, where: any) =>
        (where.id === undefined || f.id === where.id) &&
        f.customer.id === where.customer &&
        f.workspace.id === where.workspace &&
        f.deleted === where.deleted;
    const factRepository = {
        find: jest.fn(async (where: any) =>
            rows.filter(f => matches(f, where))
        ),
        findOne: jest.fn(
            async (where: any) => rows.find(f => matches(f, where)) ?? null
        ),
        getTotal: jest.fn(
            async (where: any) => rows.filter(f => matches(f, where)).length
        ),
        create: jest.fn(async (data: any) => {
            const created = fact(`new-${rows.length}`, {
                ...data,
                workspace: { id: data.workspace },
                customer: { id: data.customer },
            });
            rows.push(created);
            return created;
        }),
        save: jest.fn(async (entity: CustomerFactEntity) => entity),
    };
    const customerRepository = {
        findOne: jest.fn(async (where: any) =>
            customers[where.id] === where.workspace ? { id: where.id } : null
        ),
    };
    const service = new CustomerFactService(
        factRepository as any,
        customerRepository as any
    );
    return { service, rows, factRepository };
}

describe('CustomerFactService', () => {
    it('lists the live facts, oldest first, without deleted ones', async () => {
        const { service } = makeHarness([
            fact('f1', { kind: KIND.ALLERGY_DIET, text: 'Dị ứng đậu phộng' }),
            fact('f2', { deleted: true }),
        ]);

        const list = await service.list('c1', 'w1');

        expect(list).toEqual([
            expect.objectContaining({
                id: 'f1',
                kind: KIND.ALLERGY_DIET,
                text: 'Dị ứng đậu phộng',
                source: SOURCE.CLASSIFIER,
            }),
        ]);
    });

    it('404s for a customer of another workspace', async () => {
        const { service } = makeHarness();

        await expect(service.list('c1', 'w2')).rejects.toBeInstanceOf(
            NotFoundException
        );
    });

    it('adds a staff fact, trimmed', async () => {
        const { service, rows } = makeHarness();

        const created = await service.create(
            'c1',
            'w1',
            { kind: KIND.COMPANION, text: '  Hay đi cùng mẹ  ' },
            'u1'
        );

        expect(created).toEqual(
            expect.objectContaining({
                kind: KIND.COMPANION,
                text: 'Hay đi cùng mẹ',
                source: SOURCE.STAFF,
            })
        );
        expect(rows).toHaveLength(1);
    });

    it(`refuses an 11th fact (cap ${CUSTOMER_FACT_MAX})`, async () => {
        const { service } = makeHarness(
            Array.from({ length: CUSTOMER_FACT_MAX }, (_, i) => fact(`f${i}`))
        );

        await expect(
            service.create(
                'c1',
                'w1',
                { kind: KIND.OTHER, text: 'Một điều nữa' },
                'u1'
            )
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('a staff edit marks the fact as staff-owned', async () => {
        const { service, rows } = makeHarness([fact('f1')]);

        const updated = await service.update(
            'c1',
            'w1',
            'f1',
            { text: 'Thích không đường' },
            'u1'
        );

        expect(updated.text).toBe('Thích không đường');
        expect(updated.kind).toBe(KIND.PREFERENCE);
        expect(rows[0].source).toBe(SOURCE.STAFF);
    });

    it('an edit with nothing to change leaves an AI fact to the AI', async () => {
        const { service, rows, factRepository } = makeHarness([fact('f1')]);

        await service.update('c1', 'w1', 'f1', {}, 'u1');

        expect(rows[0].source).toBe(SOURCE.CLASSIFIER);
        expect(factRepository.save).not.toHaveBeenCalled();
    });

    it("404s for another customer's fact", async () => {
        const { service } = makeHarness([fact('f1')]);

        await expect(
            service.update('c2', 'w1', 'f1', { text: 'x' }, 'u1')
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
            service.delete('c2', 'w1', 'f1', 'u1')
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('404s when editing a deleted fact', async () => {
        const { service } = makeHarness([fact('f1', { deleted: true })]);

        await expect(
            service.update('c1', 'w1', 'f1', { text: 'x' }, 'u1')
        ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('deletes softly, keeping the text so the AI does not add it back', async () => {
        const { service, rows } = makeHarness([fact('f1')]);

        await service.delete('c1', 'w1', 'f1', 'u1');

        expect(rows[0].deleted).toBe(true);
        expect(rows[0].deletedAt).toBeInstanceOf(Date);
        expect(rows[0].deletedBy).toBe('u1');
        expect(rows[0].text).toBe('Thích ít đường');
        await expect(service.list('c1', 'w1')).resolves.toEqual([]);
    });
});
