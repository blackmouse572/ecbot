import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
    CUSTOMER_FACT_MAX,
    CUSTOMER_FACT_TEXT_MAX,
} from '../constants/customer-fact.constant';
import { CustomerFactCreateRequestDto } from '../dtos/request/customer-fact.create.request.dto';
import { CustomerFactUpdateRequestDto } from '../dtos/request/customer-fact.update.request.dto';
import { CustomerFactGetResponseDto } from '../dtos/response/customer-fact.get.response.dto';
import {
    ENUM_CUSTOMER_FACT_KIND,
    ENUM_CUSTOMER_FACT_SOURCE,
} from '../enums/customer-fact.enum';
import {
    ICustomerFactChange,
    ICustomerFactClassifierInput,
} from '../interfaces/customer-fact.interface';
import { CustomerFactEntity } from '../repository/entities/customer-fact.entity';
import { CustomerFactRepository } from '../repository/repositories/customer-fact.repository';
import { CustomerRepository } from '../repository/repositories/customer.repository';
import { customerFactKey } from '../utils/customer-fact-key.util';

/** "Ghi nhớ": staff reading and editing what the shop remembers about a customer. */
@Injectable()
export class CustomerFactService {
    private readonly logger = new Logger(CustomerFactService.name);

    constructor(
        private readonly factRepository: CustomerFactRepository,
        private readonly customerRepository: CustomerRepository
    ) {}

    async list(
        customerId: string,
        workspaceId: string
    ): Promise<CustomerFactGetResponseDto[]> {
        await this.assertCustomer(customerId, workspaceId);
        const facts = await this.factRepository.find(
            this.live(customerId, workspaceId),
            { orderBy: { createdAt: 'ASC' } }
        );
        const conversations = await this.factRepository.conversationIdsOf(
            facts.flatMap(f => (f.sourceMessageId ? [f.sourceMessageId] : []))
        );
        return facts.map(fact => ({
            ...this.map(fact),
            sourceConversationId: fact.sourceMessageId
                ? (conversations.get(fact.sourceMessageId) ?? null)
                : null,
        }));
    }

    async create(
        customerId: string,
        workspaceId: string,
        dto: CustomerFactCreateRequestDto,
        userId: string
    ): Promise<CustomerFactGetResponseDto> {
        await this.assertCustomer(customerId, workspaceId);
        const count = await this.factRepository.getTotal(
            this.live(customerId, workspaceId)
        );
        if (count >= CUSTOMER_FACT_MAX) {
            throw new BadRequestException({
                statusCode: 400,
                message: 'customer.fact.error.limit',
                _metadata: {
                    customProperty: {
                        messageProperties: { max: CUSTOMER_FACT_MAX },
                    },
                },
            });
        }
        const fact = await this.factRepository.create(
            {
                workspace: workspaceId,
                customer: customerId,
                kind: dto.kind,
                text: dto.text.trim(),
                source: ENUM_CUSTOMER_FACT_SOURCE.STAFF,
                createdBy: userId,
                updatedBy: userId,
            } as any // ids for the relations; em.create turns them into references
        );
        return this.map(fact);
    }

    /** A staff edit makes the fact staff-owned, so the classifier leaves it alone. */
    async update(
        customerId: string,
        workspaceId: string,
        factId: string,
        dto: CustomerFactUpdateRequestDto,
        userId: string
    ): Promise<CustomerFactGetResponseDto> {
        const fact = await this.findLive(customerId, workspaceId, factId);
        if (dto.kind === undefined && dto.text === undefined) {
            return this.map(fact);
        }
        if (dto.kind !== undefined) fact.kind = dto.kind;
        if (dto.text !== undefined) fact.text = dto.text.trim();
        fact.source = ENUM_CUSTOMER_FACT_SOURCE.STAFF;
        await this.factRepository.save(fact, { actionBy: userId as any });
        return this.map(fact);
    }

    /** Soft delete: the text stays so the classifier does not learn it again. */
    async delete(
        customerId: string,
        workspaceId: string,
        factId: string,
        userId: string
    ): Promise<void> {
        const fact = await this.findLive(customerId, workspaceId, factId);
        fact.deleted = true;
        fact.deletedAt = new Date();
        fact.deletedBy = userId as any; // same id-as-reference as save's actionBy
        fact.source = ENUM_CUSTOMER_FACT_SOURCE.STAFF;
        await this.factRepository.save(fact, { actionBy: userId as any });
    }

    /** The facts the classifier sees: live ones, and what staff deleted. */
    async classifierInput(
        customerId: string,
        workspaceId: string
    ): Promise<ICustomerFactClassifierInput> {
        const facts = await this.factRepository.find(
            { customer: customerId, workspace: workspaceId },
            { orderBy: { createdAt: 'ASC' } }
        );
        const staff = ENUM_CUSTOMER_FACT_SOURCE.STAFF;
        return {
            current_facts: facts
                .filter(f => !f.deleted)
                .map(f => ({
                    id: f.id,
                    kind: f.kind,
                    text: f.text,
                    locked: f.source === staff,
                })),
            removed_facts: facts
                .filter(f => f.deleted && f.source === staff)
                .map(f => f.text),
        };
    }

    /**
     * Applies the classifier's changes. Checked again here: only its own
     * (CLASSIFIER) live facts change, no add of a text already kept or that
     * staff deleted, and adds stop at the cap. Returns how many applied.
     */
    async applyClassifierChanges(
        customerId: string,
        workspaceId: string,
        messages: { id: string }[],
        changes: ICustomerFactChange[]
    ): Promise<number> {
        if (!changes.length) return 0;
        const facts = await this.factRepository.find({
            customer: customerId,
            workspace: workspaceId,
        });
        const live = facts.filter(f => !f.deleted);
        const known = new Set(
            facts
                .filter(
                    f =>
                        !f.deleted ||
                        f.source === ENUM_CUSTOMER_FACT_SOURCE.STAFF
                )
                .map(f => customerFactKey(f.text))
        );
        const kinds = Object.values(ENUM_CUSTOMER_FACT_KIND);
        let count = live.length;
        let applied = 0;
        // Removes and updates first, so a slot a remove frees is there for
        // an add whatever order the model listed them in.
        const ordered = [
            ...changes.filter(c => c.action !== 'add'),
            ...changes.filter(c => c.action === 'add'),
        ];
        try {
            for (const change of ordered) {
                const text = (change.text ?? '')
                    .trim()
                    .slice(0, CUSTOMER_FACT_TEXT_MAX);
                const key = customerFactKey(text);
                const kind = kinds.includes(change.kind)
                    ? change.kind
                    : undefined;
                const sourceMessageId =
                    messages[change.message_index]?.id ?? null;
                if (change.action === 'add') {
                    if (!text || known.has(key) || count >= CUSTOMER_FACT_MAX) {
                        continue;
                    }
                    await this.factRepository.create({
                        workspace: workspaceId,
                        customer: customerId,
                        kind: kind ?? ENUM_CUSTOMER_FACT_KIND.OTHER,
                        text,
                        source: ENUM_CUSTOMER_FACT_SOURCE.CLASSIFIER,
                        sourceMessageId,
                    } as any); // ids for the relations; em.create turns them into references
                    known.add(key);
                    count += 1;
                    applied += 1;
                    continue;
                }
                const fact = live.find(f => f.id === change.fact_id);
                if (
                    !fact ||
                    fact.deleted ||
                    fact.source !== ENUM_CUSTOMER_FACT_SOURCE.CLASSIFIER
                ) {
                    continue;
                }
                if (change.action === 'remove') {
                    fact.deleted = true;
                    fact.deletedAt = new Date();
                    count -= 1;
                } else if (text && !known.has(key)) {
                    // Same rule as add: never a text kept or staff deleted.
                    fact.kind = kind ?? fact.kind;
                    fact.text = text;
                    known.add(key);
                } else {
                    continue;
                }
                fact.sourceMessageId = sourceMessageId;
                await this.factRepository.save(fact);
                applied += 1;
            }
        } catch (err) {
            this.logger.warn(
                `facts: stopped after ${applied} change(s) customer=${customerId}: ${(err as Error).message}`
            );
        }
        return applied;
    }

    private map(fact: CustomerFactEntity): CustomerFactGetResponseDto {
        return plainToInstance(CustomerFactGetResponseDto, fact, {
            excludeExtraneousValues: true,
        });
    }

    private live(customerId: string, workspaceId: string) {
        return { customer: customerId, workspace: workspaceId, deleted: false };
    }

    private async findLive(
        customerId: string,
        workspaceId: string,
        factId: string
    ): Promise<CustomerFactEntity> {
        const fact = await this.factRepository.findOne({
            id: factId,
            ...this.live(customerId, workspaceId),
        });
        if (!fact) {
            throw new NotFoundException({
                statusCode: 404,
                message: 'customer.fact.error.notFound',
            });
        }
        return fact;
    }

    private async assertCustomer(
        customerId: string,
        workspaceId: string
    ): Promise<void> {
        const customer = await this.customerRepository.findOne({
            id: customerId,
            workspace: workspaceId,
        } as any);
        if (!customer) {
            throw new NotFoundException({
                statusCode: 404,
                message: 'customer.error.notFound',
            });
        }
    }
}
