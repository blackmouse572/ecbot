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
        (where.deleted === undefined || f.deleted === where.deleted);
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
        conversationIdsOf: jest.fn(
            async (ids: string[]) =>
                new Map(ids.map(id => [id, `conv-of-${id}`]))
        ),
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

    it('points each fact at the message and conversation it came from', async () => {
        const { service } = makeHarness([
            fact('f1', { sourceMessageId: 'm1' }),
            fact('f2', { source: SOURCE.STAFF }),
        ]);

        const list = await service.list('c1', 'w1');

        expect(list[0]).toEqual(
            expect.objectContaining({
                sourceMessageId: 'm1',
                sourceConversationId: 'conv-of-m1',
            })
        );
        expect(list[1].sourceMessageId ?? null).toBeNull();
        expect(list[1].sourceConversationId ?? null).toBeNull();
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

    describe('with the classifier', () => {
        const messages = [{ id: 'm0' }, { id: 'm1' }, { id: 'm2' }];

        it('sends live facts, staff ones locked, and the texts staff deleted', async () => {
            const { service } = makeHarness([
                fact('f1', { text: 'Không ăn cay' }),
                fact('f2', { source: SOURCE.STAFF, text: 'Đi cùng mẹ' }),
                fact('f3', {
                    source: SOURCE.STAFF,
                    deleted: true,
                    text: 'Ngồi ngoài trời',
                }),
                // The customer said it changed: it may come back.
                fact('f4', { deleted: true, text: 'Ăn chay' }),
            ]);

            await expect(service.classifierInput('c1', 'w1')).resolves.toEqual({
                current_facts: [
                    {
                        id: 'f1',
                        kind: KIND.PREFERENCE,
                        text: 'Không ăn cay',
                        locked: false,
                    },
                    {
                        id: 'f2',
                        kind: KIND.PREFERENCE,
                        text: 'Đi cùng mẹ',
                        locked: true,
                    },
                ],
                removed_facts: ['Ngồi ngoài trời'],
            });
        });

        it('adds a fact with the message it came from', async () => {
            const { service, rows } = makeHarness();

            const applied = await service.applyClassifierChanges(
                'c1',
                'w1',
                messages,
                [
                    {
                        action: 'add',
                        kind: KIND.ALLERGY_DIET,
                        text: 'Dị ứng đậu phộng',
                        message_index: 2,
                    },
                ]
            );

            expect(applied).toBe(1);
            expect(rows[0]).toEqual(
                expect.objectContaining({
                    kind: KIND.ALLERGY_DIET,
                    text: 'Dị ứng đậu phộng',
                    source: SOURCE.CLASSIFIER,
                    sourceMessageId: 'm2',
                })
            );
        });

        it('skips an add it already has, one staff removed, and past the cap', async () => {
            const { service, rows } = makeHarness([
                ...Array.from({ length: CUSTOMER_FACT_MAX - 1 }, (_, i) =>
                    fact(`f${i}`, { text: `fact ${i}` })
                ),
                fact('gone', {
                    source: SOURCE.STAFF,
                    deleted: true,
                    text: 'Ngồi ngoài trời',
                }),
            ]);

            const applied = await service.applyClassifierChanges(
                'c1',
                'w1',
                messages,
                [
                    {
                        action: 'add',
                        kind: KIND.OTHER,
                        text: 'FACT 0',
                        message_index: 0,
                    },
                    {
                        action: 'add',
                        kind: KIND.OTHER,
                        text: 'ngồi ngoài trời',
                        message_index: 0,
                    },
                    {
                        action: 'add',
                        kind: KIND.OTHER,
                        text: 'new one',
                        message_index: 0,
                    },
                    {
                        action: 'add',
                        kind: KIND.OTHER,
                        text: 'one too many',
                        message_index: 0,
                    },
                ]
            );

            expect(applied).toBe(1);
            expect(rows.filter(r => !r.deleted)).toHaveLength(
                CUSTOMER_FACT_MAX
            );
        });

        it('updates and removes only its own facts', async () => {
            const { service, rows } = makeHarness([
                fact('mine', { text: 'Không ăn cay' }),
                fact('staff', { source: SOURCE.STAFF, text: 'Đi cùng mẹ' }),
            ]);

            const applied = await service.applyClassifierChanges(
                'c1',
                'w1',
                messages,
                [
                    {
                        action: 'update',
                        fact_id: 'mine',
                        kind: KIND.PREFERENCE,
                        text: 'Ăn cay vừa',
                        message_index: 0,
                    },
                    {
                        action: 'remove',
                        fact_id: 'staff',
                        kind: KIND.COMPANION,
                        text: '',
                        message_index: 0,
                    },
                    {
                        action: 'update',
                        fact_id: 'other',
                        kind: KIND.OTHER,
                        text: 'x',
                        message_index: 0,
                    },
                ]
            );

            expect(applied).toBe(1);
            expect(rows[0]).toEqual(
                expect.objectContaining({
                    text: 'Ăn cay vừa',
                    source: SOURCE.CLASSIFIER,
                    sourceMessageId: 'm0',
                })
            );
            expect(rows[1].deleted).toBe(false);
        });

        it('an add listed before the remove that frees a slot still lands', async () => {
            const { service, rows } = makeHarness(
                Array.from({ length: CUSTOMER_FACT_MAX }, (_, i) =>
                    fact(`f${i}`, { text: `fact ${i}` })
                )
            );

            const applied = await service.applyClassifierChanges(
                'c1',
                'w1',
                messages,
                [
                    {
                        action: 'add',
                        kind: KIND.OTHER,
                        text: 'new one',
                        message_index: 0,
                    },
                    {
                        action: 'remove',
                        fact_id: 'f0',
                        kind: KIND.PREFERENCE,
                        text: '',
                        message_index: 0,
                    },
                ]
            );

            expect(applied).toBe(2);
            expect(rows.filter(r => !r.deleted).map(r => r.text)).toContain(
                'new one'
            );
        });

        it('an update never brings back a staff-deleted text or copies another fact', async () => {
            const { service, rows } = makeHarness([
                fact('mine', { text: 'Thích ít đường' }),
                fact('other', { text: 'Hay đi cùng mẹ' }),
                fact('gone', {
                    source: SOURCE.STAFF,
                    deleted: true,
                    text: 'Ngồi ngoài trời',
                }),
            ]);

            const applied = await service.applyClassifierChanges(
                'c1',
                'w1',
                messages,
                [
                    {
                        action: 'update',
                        fact_id: 'mine',
                        kind: KIND.PREFERENCE,
                        text: 'ngồi ngoài trời',
                        message_index: 0,
                    },
                    {
                        action: 'update',
                        fact_id: 'mine',
                        kind: KIND.PREFERENCE,
                        text: 'hay đi cùng  mẹ',
                        message_index: 0,
                    },
                ]
            );

            expect(applied).toBe(0);
            expect(rows[0].text).toBe('Thích ít đường');
        });

        it('a fact the customer said no longer holds is deleted as the classifier', async () => {
            const { service, rows } = makeHarness([fact('mine')]);

            await service.applyClassifierChanges('c1', 'w1', messages, [
                {
                    action: 'remove',
                    fact_id: 'mine',
                    kind: KIND.PREFERENCE,
                    text: '',
                    message_index: 1,
                },
            ]);

            expect(rows[0].deleted).toBe(true);
            expect(rows[0].source).toBe(SOURCE.CLASSIFIER);
        });
    });
});
