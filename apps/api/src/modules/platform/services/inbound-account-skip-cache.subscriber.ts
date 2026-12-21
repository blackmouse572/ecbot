import { EventArgs, EventSubscriber } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { InboundAccountSkipCacheService } from './inbound-account-skip-cache.service';

/**
 * Clears a remembered skipped channel whenever its account row is written
 * through the ORM: an agent linked or unlinked (the chatbot side of the link
 * is the account's `chatbot` column), the channel switched on or off, deleted,
 * restored, or relinked. One hook covers every path that writes an account,
 * including ones added later, instead of a call in each service.
 *
 * An account linked by reference (`chatbot.accounts.add(em.getReference(...))`)
 * reaches the hook with only its id, so its external id is read back first.
 *
 * Raw SQL writes (`nativeUpdate`, `updateManyRaw`) bypass it; the cache TTL
 * covers those, and today they only ever turn channels off or delete them,
 * which a remembered skip already handles.
 */
@Injectable()
export class InboundAccountSkipCacheSubscriber
    implements EventSubscriber<AccountEntity>, OnModuleInit
{
    private readonly logger = new Logger(
        InboundAccountSkipCacheSubscriber.name
    );

    constructor(
        private readonly em: EntityManager,
        private readonly skips: InboundAccountSkipCacheService
    ) {}

    onModuleInit(): void {
        this.em.getEventManager().registerSubscriber(this);
    }

    getSubscribedEntities() {
        return [AccountEntity];
    }

    afterCreate(args: EventArgs<AccountEntity>): void {
        this.forget(args);
    }

    afterUpdate(args: EventArgs<AccountEntity>): void {
        this.forget(args);
    }

    afterUpsert(args: EventArgs<AccountEntity>): void {
        this.forget(args);
    }

    afterDelete(args: EventArgs<AccountEntity>): void {
        this.forget(args);
    }

    private forget({ entity }: EventArgs<AccountEntity>): void {
        if (entity?.externalId) {
            this.skips.forget(entity.externalId);
            return;
        }

        if (!entity?.id) return;

        // Not awaited: the write must not wait on, or fail because of, the
        // cache. A fork reads outside the flush in progress; the external id
        // of an existing row never changes, so the committed value is right.
        this.em
            .fork()
            .findOne(
                AccountEntity,
                { id: entity.id },
                { fields: ['externalId'], filters: false }
            )
            .then(account => {
                if (account?.externalId) this.skips.forget(account.externalId);
            })
            .catch((error: unknown) => {
                this.logger.warn(
                    `Skip cache lookup failed for account ${entity.id}: ${String(error)}`
                );
            });
    }
}
