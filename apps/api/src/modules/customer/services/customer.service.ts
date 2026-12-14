import {
    IDatabaseFindAllOptions,
    IDatabaseFindOneOptions,
} from '@app/common/database/interfaces/database.interface';
import {
    Inject,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { CustomerMarketingSummaryResponseDto } from '../dtos/response/customer-marketing-summary.response.dto';
import { CustomerGetResponseDto } from '../dtos/response/customer.get.response.dto';
import { CustomerWorkspaceGetResponseDto } from '../dtos/response/customer.workspace-get.response.dto';
import {
    ICustomerConversationSummary,
    ICustomerService,
    ICustomerUpdate,
    IResolveContactPoint,
    IResolveContactPointResult,
} from '../interfaces/customer.service.interface';
import {
    CUSTOMER_LIMIT,
    CustomerLimit,
} from '../interfaces/customer-limit.interface';
import { CustomerEntity } from '../repository/entities/customer.entity';
import { ContactPointRepository } from '../repository/repositories/contact-point.repository';
import { CustomerRepository } from '../repository/repositories/customer.repository';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { CustomerMergeSuggestionService } from './customer-merge-suggestion.service';

import { ANONYMOUS_CHANNELS } from '../constants/customer.constant';

const CUSTOMER_LIMIT_FULL_TTL_MS = 60_000;
/** One WARNING per workspace per window: every unrecorded sender hits here. */
const CUSTOMER_LIMIT_WARN_INTERVAL_MS = 10 * 60_000;

@Injectable()
export class CustomerService implements ICustomerService {
    private readonly logger = new Logger(CustomerService.name);
    /** Workspace id → until when its customer limit is known to be full. */
    private readonly customerLimitFullUntil = new Map<string, number>();
    /** Workspace id → when its at-limit WARNING was last emitted. */
    private readonly customerLimitWarnedAt = new Map<string, number>();

    constructor(
        private readonly customerRepository: CustomerRepository,
        private readonly contactPointRepository: ContactPointRepository,
        private readonly moduleRef: ModuleRef,
        @Optional()
        @Inject(CUSTOMER_LIMIT)
        private readonly customerLimit?: CustomerLimit
    ) {}

    async findOneById(
        id: string,
        options?: IDatabaseFindOneOptions
    ): Promise<CustomerEntity | null> {
        return this.customerRepository.findOneById(id, options);
    }

    /**
     * Look up a customer by id AND workspace. Returns null if the customer
     * does not exist OR belongs to a different workspace — so callers can
     * collapse "not found" and "cross-workspace access" into a single 404
     * (BOLA prevention).
     */
    async findOneByIdInWorkspace(
        id: string,
        workspaceId: string,
        options?: IDatabaseFindOneOptions
    ): Promise<CustomerEntity | null> {
        return this.customerRepository.findOne(
            {
                id,
                workspace: workspaceId,
                deletedAt: null,
                mergedIntoCustomerId: null,
            } as any,
            options
        );
    }

    async findByWorkspace(
        workspaceId: string,
        find?: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<CustomerEntity[]> {
        return this.customerRepository.findByWorkspace(
            workspaceId,
            find,
            options
        );
    }

    async countByWorkspace(
        workspaceId: string,
        find?: Record<string, any>
    ): Promise<number> {
        return this.customerRepository.countByWorkspace(workspaceId, find);
    }

    async update(
        id: string,
        patch: ICustomerUpdate,
        workspaceId?: string
    ): Promise<CustomerEntity> {
        // BOLA guard: when a workspaceId is provided (always the case from
        // workspace-scoped controllers), refuse to update a customer that
        // lives in another workspace. Collapse to 404 to avoid leaking
        // existence to outsiders.
        const customer = workspaceId
            ? await this.findOneByIdInWorkspace(id, workspaceId)
            : await this.customerRepository.findOneById(id);
        if (!customer) {
            throw new NotFoundException({
                message: 'customer.error.notFound',
                statusCode: 404,
            });
        }

        const updated = await this.customerRepository.updateEntity(
            { id },
            patch as any
        );

        if (!updated) {
            throw new NotFoundException({
                message: 'customer.error.notFound',
                statusCode: 404,
            });
        }

        // Operator-edit path: when phone/email is touched, fire the contact
        // field changed hook so #169 match detection can pick up duplicates.
        // Prefer the caller-provided scope; fall back to the customer's own
        // workspace when update() was called without one.
        const effectiveWorkspaceId =
            workspaceId ??
            (customer.workspace as any)?.id ??
            (customer.workspace as any);
        if (effectiveWorkspaceId) {
            if (patch.phone !== undefined && patch.phone !== null) {
                await this._onContactFieldChanged(
                    id,
                    'phone',
                    patch.phone,
                    effectiveWorkspaceId
                );
            }
            if (patch.email !== undefined && patch.email !== null) {
                await this._onContactFieldChanged(
                    id,
                    'email',
                    patch.email,
                    effectiveWorkspaceId
                );
            }
        }

        return updated;
    }

    /** The Customer behind a sender, without creating one. */
    async findCustomerId(
        workspaceId: string,
        platform: IResolveContactPoint['platform'],
        externalSenderId: string
    ): Promise<string | null> {
        const existing =
            await this.contactPointRepository.findByWorkspacePlatformSender(
                workspaceId,
                platform,
                externalSenderId
            );
        return existing ? (existing.customer as any).id : null;
    }

    async resolveContactPoint(
        params: IResolveContactPoint
    ): Promise<IResolveContactPointResult> {
        const { workspaceId, platform, externalSenderId, createAnonymous } =
            params;

        const existing =
            await this.contactPointRepository.findByWorkspacePlatformSender(
                workspaceId,
                platform,
                externalSenderId
            );

        if (existing) {
            return {
                contactPoint: existing,
                customerId: (existing.customer as any).id,
                created: false,
            };
        }

        if (ANONYMOUS_CHANNELS.has(platform) && !createAnonymous) {
            return { contactPoint: null, customerId: null, created: false };
        }

        if (await this.isAtCustomerLimit(workspaceId)) {
            this._warnCustomerLimitReached(workspaceId, platform);
            return { contactPoint: null, customerId: null, created: false };
        }

        // No contact point yet for this (workspace, platform, sender) — create a
        // Customer and a ContactPoint together. The customer name will be
        // populated by the staleness-driven profile fetch later.
        const customer = await this.customerRepository.create({
            workspace: { id: workspaceId } as any,
        });

        const contactPoint = await this.contactPointRepository.create({
            workspace: { id: workspaceId } as any,
            customer: { id: customer.id } as any,
            platform,
            externalSenderId,
        });

        this.logger.debug(
            `Resolved new contact point ${contactPoint.id} for customer ${customer.id} (${platform}/${externalSenderId})`
        );

        return { contactPoint, customerId: customer.id, created: true };
    }

    /**
     * The conversation's Customer, created now if its sender has none yet (an
     * anonymous channel visitor who just shared something). Null when the
     * conversation is unknown or the workspace is at its customer limit.
     */
    async ensureForConversation(
        conversationId: string
    ): Promise<string | null> {
        // Resolved lazily: the conversation module already depends on this one.
        const conversationRepository = this.moduleRef.get(
            ConversationRepository,
            { strict: false }
        );
        const conversation = await conversationRepository.findOneById(
            conversationId,
            { populate: ['account', 'contactPoint'] }
        );
        if (!conversation) return null;

        const linked = conversation.contactPoint?.customer;
        if (linked) return linked.id;

        const { workspace, type } = conversation.account;
        const find = () =>
            this.contactPointRepository.findByWorkspacePlatformSender(
                workspace.id,
                type,
                conversation.senderId
            );
        let contactPoint = await find();
        if (!contactPoint) {
            if (await this.isAtCustomerLimit(workspace.id)) return null;
            // A parallel tool call may record the same visitor first: then
            // this one links the conversation to theirs.
            contactPoint =
                (await this.contactPointRepository.createWithCustomer(
                    workspace.id,
                    type,
                    conversation.senderId
                )) ?? (await find());
            if (!contactPoint) return null;
        }

        await conversationRepository.updateEntity({ id: conversation.id }, {
            contactPoint: { id: contactPoint.id },
        } as any);
        return contactPoint.customer.id;
    }

    /**
     * A dropped sender is lost data, so it has to show up at WARNING in prod.
     * Every unrecorded sender of a full workspace lands here, hence the
     * per-workspace throttle; the sender id itself stays out of the line (it
     * identifies the customer on the platform).
     */
    private _warnCustomerLimitReached(
        workspaceId: string,
        platform: IResolveContactPoint['platform']
    ): void {
        const warnedAt = this.customerLimitWarnedAt.get(workspaceId);
        if (
            warnedAt !== undefined &&
            Date.now() - warnedAt < CUSTOMER_LIMIT_WARN_INTERVAL_MS
        ) {
            return;
        }

        this.customerLimitWarnedAt.set(workspaceId, Date.now());
        this.logger.warn(
            `Customer limit reached for workspace ${workspaceId}: not recording new ${platform} senders`
        );
    }

    /** True once the workspace keeps as many customers as its plan allows. */
    async isAtCustomerLimit(workspaceId: string): Promise<boolean> {
        if (!this.customerLimit) return false;
        // Once full, every message from an unrecorded sender lands here, so a
        // "full" answer is reused for a minute instead of re-reading the plan
        // and counting customers per message.
        const fullUntil = this.customerLimitFullUntil.get(workspaceId);
        if (fullUntil !== undefined && fullUntil > Date.now()) return true;

        const limit = await this.customerLimit.getCustomerLimit(workspaceId);
        if (limit === undefined || limit === null) return false;
        const count =
            await this.customerRepository.countByWorkspace(workspaceId);
        if (count < limit) return false;
        this.customerLimitFullUntil.set(
            workspaceId,
            Date.now() + CUSTOMER_LIMIT_FULL_TTL_MS
        );
        return true;
    }

    /**
     * A customer known only from an imported order. Like a new channel
     * contact it counts toward the plan's limit (null once full) and its
     * phone runs the duplicate check.
     */
    async createFromImport(
        workspaceId: string,
        data: { phone: string; name?: string }
    ): Promise<CustomerEntity | null> {
        if (await this.isAtCustomerLimit(workspaceId)) return null;
        const customer = await this.customerRepository.create({
            workspace: workspaceId as any,
            phone: data.phone,
            name: data.name,
        } as any);
        await this._onContactFieldChanged(
            customer.id,
            'phone',
            data.phone,
            workspaceId
        );
        return customer;
    }

    async updateContactPointProfile(
        contactPointId: string,
        patch: {
            displaySenderName?: string;
            senderAvatar?: string | null;
            fetchedAt: Date;
        }
    ): Promise<void> {
        await this.contactPointRepository.updateEntity(
            { id: contactPointId },
            patch as any
        );
    }

    async fillCustomerNameIfEmpty(
        customerId: string,
        name?: string
    ): Promise<void> {
        if (!name) return;
        const customer = await this.customerRepository.findOneById(customerId);
        if (!customer || customer.name) return;
        await this.customerRepository.updateEntity({ id: customerId }, {
            name,
        } as any);
    }

    /**
     * A phone the customer typed in chat, read by the classifier. Fills an
     * empty phone only, never one already saved, and runs the duplicate
     * check like any phone write. True when it saved.
     */
    async fillPhoneIfEmpty(
        customerId: string,
        phone: string
    ): Promise<boolean> {
        if (!phone) return false;
        const customer = await this.customerRepository.findOneById(customerId);
        if (!customer || customer.phone) return false;
        // The empty check sits in the UPDATE itself, so a phone staff or
        // another task saved in between is never replaced.
        const updated = await this.customerRepository.updateRaw(
            { id: customerId, $or: [{ phone: null }, { phone: '' }] },
            // A native update skips onUpdate hooks, so stamp it here.
            { phone, updatedAt: new Date() }
        );
        if (!updated) return false;
        const workspaceId =
            (customer.workspace as any)?.id ?? (customer.workspace as any);
        await this._onContactFieldChanged(
            customerId,
            'phone',
            phone,
            workspaceId
        );
        return true;
    }

    /**
     * Merge a single metadata key/value onto the customer. Used by the agent's
     * `setCustomerField` system tool — apps/ai never writes to the DB directly,
     * so all metadata mutations funnel through this service for parity with
     * operator-driven edits.
     *
     * Phone/email writes through this path (key === 'phone' or 'email') emit a
     * contact-field-changed signal that #169 (match detection) will consume.
     */
    async setMetadataField(
        id: string,
        key: string,
        value: string
    ): Promise<CustomerEntity> {
        // Structured, indexed columns (name/phone/email/language) must be
        // written to their own columns — not the metadata JSON — so the UI
        // shows them and #169 match-detection indexes stay current. The agent
        // could mistakenly route one of these through set_customer_field, so
        // funnel them to the structured-profile path defensively.
        const STRUCTURED_KEYS = ['name', 'phone', 'email', 'language'];
        if (STRUCTURED_KEYS.includes(key)) {
            return this.updateProfileFromSystemTool(id, {
                [key]: value,
            } as {
                name?: string;
                phone?: string;
                email?: string;
                language?: string;
            });
        }
        const customer = await this.customerRepository.findOneById(id);
        if (!customer) {
            throw new NotFoundException({
                message: 'customer.error.notFound',
                statusCode: 404,
            });
        }
        const nextMetadata: Record<string, unknown> = {
            ...(customer.metadata ?? {}),
            [key]: value,
        };
        const updated = await this.customerRepository.updateEntity({ id }, {
            metadata: nextMetadata,
        } as any);
        if (!updated) {
            throw new NotFoundException({
                message: 'customer.error.notFound',
                statusCode: 404,
            });
        }
        if (key === 'phone' || key === 'email') {
            const workspaceId =
                (updated.workspace as any)?.id ?? (updated.workspace as any);
            await this._onContactFieldChanged(id, key, value, workspaceId);
        }
        return updated;
    }

    /**
     * Structured-profile patch invoked by the agent's `updateCustomerProfile`
     * system tool. Same shape as the workspace-controller `update` path but
     * scoped to the four operator-allowed columns and emits the
     * contact-field-changed event for phone/email so #169 can match later.
     */
    async updateProfileFromSystemTool(
        id: string,
        patch: {
            name?: string | null;
            phone?: string | null;
            email?: string | null;
            language?: string | null;
        }
    ): Promise<CustomerEntity> {
        // `update()` already fires the contact-field-changed hook for phone +
        // email so we don't double-dispatch here. Drop absent fields so a
        // phone-only call does not write NULL over the stored name.
        const given = Object.fromEntries(
            Object.entries(patch).filter(([, value]) => value !== undefined)
        );
        return this.update(id, given);
    }

    /**
     * Domain event hook for #169 (match detection). Routes to the
     * CustomerMergeSuggestionService which looks up duplicates in the same
     * workspace and idempotently upserts PENDING suggestions.
     */
    private async _onContactFieldChanged(
        customerId: string,
        field: 'phone' | 'email',
        value: string,
        workspaceId: string
    ): Promise<void> {
        try {
            const mergeSuggestionService = this.moduleRef.get(
                CustomerMergeSuggestionService,
                { strict: false }
            );
            await mergeSuggestionService.detectAndUpsert({
                workspaceId,
                customerId,
                field,
                value,
            });
        } catch (err: any) {
            this.logger.error(
                `Match detection failed for customer ${customerId} field ${field}: ${err?.message}`
            );
        }
    }

    mapGet(customer: CustomerEntity): CustomerGetResponseDto {
        return plainToInstance(CustomerGetResponseDto, customer, {
            excludeExtraneousValues: true,
        });
    }

    mapWorkspaceGet(customer: CustomerEntity): CustomerWorkspaceGetResponseDto {
        return plainToInstance(CustomerWorkspaceGetResponseDto, customer, {
            excludeExtraneousValues: true,
        });
    }

    /**
     * Conversation count and channels per customer, for the list page.
     * Customers with no conversation are absent from the map.
     */
    async summarizeConversations(
        customerIds: string[],
        workspaceId: string
    ): Promise<Map<string, ICustomerConversationSummary>> {
        if (customerIds.length === 0) return new Map();

        // Resolved lazily: the conversation module already depends on this one.
        const conversationRepository = this.moduleRef.get(
            ConversationRepository,
            { strict: false }
        );
        const rows = await conversationRepository.summarizeByCustomerIds(
            customerIds,
            workspaceId
        );

        return new Map(
            rows.map(row => [
                row.customerId,
                {
                    conversationCount: row.conversationCount,
                    channels: row.channels,
                    lastMessageAt: row.lastMessageAt,
                },
            ])
        );
    }

    mapList(
        customers: CustomerEntity[],
        summaries?: Map<string, ICustomerConversationSummary>,
        marketing?: Map<string, CustomerMarketingSummaryResponseDto>,
        tagIds?: Map<string, string[]>
    ): CustomerGetResponseDto[] {
        return customers.map(c => {
            const dto = this.mapGet(c);
            if (summaries) {
                const summary = summaries.get(c.id);
                dto.conversationCount = summary?.conversationCount ?? 0;
                dto.channels = summary?.channels ?? [];
                dto.lastMessageAt = summary?.lastMessageAt ?? null;
            }
            if (marketing) dto.marketing = marketing.get(c.id);
            if (tagIds) dto.tagIds = tagIds.get(c.id) ?? [];
            return dto;
        });
    }
}
