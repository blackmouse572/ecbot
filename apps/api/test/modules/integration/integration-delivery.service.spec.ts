import { MessageService } from '@app/common/message/services/message.service';
import {
    ENUM_INTEGRATION_CHAT_LINK_STATUS as LINK_STATUS,
    ENUM_INTEGRATION_PROVIDER as PROVIDER,
    ENUM_INTEGRATION_STATUS as STATUS,
} from '@app/modules/integration/enums/integration.enum';
import { ENUM_WORKSPACE_EVENT } from '@app/modules/integration/enums/workspace-event.enum';
import {
    IntegrationSendError,
    IntegrationSendErrorKind as ErrorKind,
} from '@app/modules/integration/errors/integration-send.error';
import { IDestination } from '@app/modules/integration/interfaces/integration-destination.interface';
import { IWorkspaceEvent } from '@app/modules/integration/interfaces/workspace-event.interface';
import { IntegrationChatLinkEntity } from '@app/modules/integration/repository/entities/integration-chat-link.entity';
import { IntegrationEntity } from '@app/modules/integration/repository/entities/integration.entity';
import { IntegrationChatLinkRepository } from '@app/modules/integration/repository/repositories/integration-chat-link.repository';
import { IntegrationRepository } from '@app/modules/integration/repository/repositories/integration.repository';
import { IntegrationDeliveryService } from '@app/modules/integration/services/integration-delivery.service';
import { IntegrationProviderRegistry } from '@app/modules/integration/services/integration-provider.registry';
import { NotificationService } from '@app/modules/notification/services/notification.service';
import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_ROLE_TYPE as ROLE,
    ENUM_POLICY_SUBJECT as SUBJECT,
} from '@app/modules/policy/enums/policy.enum';
import { ENUM_USER_STATUS } from '@app/modules/user/enums/user.enum';
import { WorkspaceMemberRepository } from '@app/modules/workspace/repository/repositories/workspace-member.repository';
import { EntityManager, RawQueryFragment } from '@mikro-orm/postgresql';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { stub } from './stub.util';

type Row = Record<string, unknown>;

const NOW = new Date('2026-12-21T10:00:00.000Z');
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const CHAT: IDestination = { kind: 'CHAT', linkId: 'link-1' };
const HOOK: IDestination = { kind: 'WEBHOOK', integrationId: 'int-1' };

const event: IWorkspaceEvent = {
    id: 'evt_1',
    type: ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF,
    workspaceId: 'ws-1',
    recipientIds: ['u-1'],
    title: 'T',
    message: 'M',
    actionUrl: '/shop/conversations/c-1',
    data: { conversationId: 'c-1' },
    createdAt: NOW.toISOString(),
};

const platformEvent: IWorkspaceEvent = {
    ...event,
    type: ENUM_WORKSPACE_EVENT.PLATFORM_WAITLIST_JOINED,
    workspaceId: null,
    recipientIds: [],
    actionUrl: 'https://admin.example/waitlist',
};

const user = (id: string, overrides: Row = {}) => ({
    id,
    status: ENUM_USER_STATUS.ACTIVE,
    deleted: false,
    ...overrides,
});

const role = (...subjects: SUBJECT[]) => ({
    isActive: true,
    type: ROLE.WORKSPACE_MEMBER,
    permissions: subjects.map(subject => ({
        subject,
        action: [ENUM_POLICY_ACTION.MANAGE],
    })),
});

/** The conditions these repositories use: equality, null, `$lte` and a JSON key. */
function matches(row: Row, where: Row): boolean {
    return Object.entries(where).every(([key, expected]) => {
        const value = row[key] ?? null;

        if (expected && typeof expected === 'object') {
            return '$lte' in expected
                ? value instanceof Date && value <= (expected.$lte as unknown)
                : matches((value ?? {}) as Row, expected as Row);
        }

        return value === expected;
    });
}

/** What Postgres would store: a value, or the one SQL expression in use. */
function applied(row: Row, data: Row): Row {
    return Object.fromEntries(
        Object.entries(data).map(([key, value]) => {
            if (!(value instanceof RawQueryFragment)) return [key, value];

            expect(value.sql).toBe('coalesce(failing_since, ?)');

            return [key, row.failingSince ?? value.params[0]];
        })
    );
}

/**
 * Real repositories over two in-memory rows. Every read is a copy, as in two
 * API instances, so only the conditional updates can keep them in step.
 */
function setup(
    options: {
        integration?: Row;
        link?: Row;
        members?: Row[];
        managers?: Row[];
        config?: Record<string, string>;
    } = {}
) {
    const integration: Row = {
        id: 'int-1',
        provider: PROVIDER.TELEGRAM,
        name: 'Shop bot',
        credential: 'stored-1',
        config: {},
        status: STATUS.ACTIVE,
        deleted: false,
        workspace: { id: 'ws-1', slug: 'shop', owner: user('owner') },
        ...options.integration,
    };

    const link: Row = {
        id: 'link-1',
        user: user('u-1'),
        externalChatId: 'chat-1',
        status: LINK_STATUS.ACTIVE,
        mutedEvents: [],
        deleted: false,
        ...options.link,
    };

    const rowOf = (entity: unknown) =>
        entity === IntegrationEntity ? integration : link;

    const em = {
        findOne: jest.fn(async (entity: unknown, where: Row) => {
            const row = rowOf(entity);

            if (!matches(row, where)) return null;

            return row === link
                ? { ...link, integration: { ...integration } }
                : { ...row };
        }),
        nativeUpdate: jest.fn(
            async (entity: unknown, where: Row, data: Row) => {
                const row = rowOf(entity);

                if (!matches(row, where)) return 0;
                Object.assign(row, applied(row, data));

                return 1;
            }
        ),
    };

    const members = {
        find: jest.fn(async (where: Row) =>
            (
                options.members ?? [
                    { isActive: true, role: role(SUBJECT.CONVERSATION) },
                ]
            ).filter(member => where.deleted !== false || !member.deleted)
        ),
        findActiveByWorkspace: jest
            .fn()
            .mockResolvedValue(options.managers ?? []),
    };

    const sendAlert = jest.fn().mockResolvedValue(undefined);
    const notifications = { create: jest.fn().mockResolvedValue({}) };

    const config: Record<string, string> = options.config ?? {
        'home.url': 'https://app.example',
    };

    const service = new IntegrationDeliveryService(
        new IntegrationRepository(stub<EntityManager>(em)),
        new IntegrationChatLinkRepository(stub<EntityManager>(em)),
        stub<WorkspaceMemberRepository>(members),
        stub<IntegrationProviderRegistry>({ get: () => ({ sendAlert }) }),
        stub<NotificationService>(notifications),
        stub<MessageService>({
            setMessage: (
                key: string,
                opts?: { properties?: Record<string, string> }
            ) =>
                opts?.properties
                    ? `${key}|${JSON.stringify(opts.properties)}`
                    : key,
        }),
        stub<ConfigService>({ get: (key: string) => config[key] })
    );

    return {
        service,
        integration,
        link,
        em,
        members,
        sendAlert,
        notifications,
    };
}

const webhook = (overrides: Row = {}): Row => ({
    provider: PROVIDER.WEBHOOK,
    name: 'ERP',
    config: {
        url: 'https://shop.example/hook',
        events: [ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF],
    },
    ...overrides,
});

const platform = (): Row => ({ workspace: null });

const superAdmin = (overrides: Row = {}) =>
    user('admin-1', {
        role: { isActive: true, type: ROLE.SUPER_ADMIN },
        ...overrides,
    });

const recipientsOf = (create: jest.Mock) =>
    create.mock.calls.map(([dto]) => (dto as { recipient: string }).recipient);

describe('IntegrationDeliveryService', () => {
    let logged: jest.SpyInstance[];

    beforeEach(() => {
        jest.useFakeTimers({ now: NOW });
        logged = (['error', 'warn', 'log', 'debug'] as const).map(level =>
            jest.spyOn(Logger.prototype, level).mockImplementation()
        );
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    describe('who may receive it', () => {
        it('sends to a member whose role covers the subject', async () => {
            const { service, sendAlert, members } = setup();

            await service.deliver(event, CHAT);

            expect(sendAlert).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'int-1' }),
                'chat-1',
                event,
                'https://app.example/shop/conversations/c-1'
            );
            expect(members.find).toHaveBeenCalledWith(
                {
                    workspace: 'ws-1',
                    user: 'u-1',
                    isActive: true,
                    deleted: false,
                },
                { populate: ['role'] }
            );
        });

        it('skips a member whose rows were deleted with the workspace', async () => {
            // Deleting a workspace leaves `isActive` true on its member rows.
            const { service, sendAlert } = setup({
                members: [
                    {
                        isActive: true,
                        deleted: true,
                        role: role(SUBJECT.CONVERSATION),
                    },
                ],
            });

            await expect(service.deliver(event, CHAT)).resolves.toBeUndefined();

            expect(sendAlert).not.toHaveBeenCalled();
        });

        it('skips a member who was removed', async () => {
            const { service, sendAlert } = setup({ members: [] });

            await expect(service.deliver(event, CHAT)).resolves.toBeUndefined();

            expect(sendAlert).not.toHaveBeenCalled();
        });

        it('skips a member whose role lost the subject', async () => {
            const { service, sendAlert } = setup({
                members: [{ isActive: true, role: role(SUBJECT.ACCOUNT) }],
            });

            await expect(service.deliver(event, CHAT)).resolves.toBeUndefined();

            expect(sendAlert).not.toHaveBeenCalled();
        });

        it('sends when any one of several roles covers the subject', async () => {
            const { service, sendAlert } = setup({
                members: [
                    { isActive: true, role: role(SUBJECT.ACCOUNT) },
                    { isActive: true, role: role(SUBJECT.CONVERSATION) },
                ],
            });

            await service.deliver(event, CHAT);

            expect(sendAlert).toHaveBeenCalledTimes(1);
        });

        describe('when a purchase needs two subjects from two roles', () => {
            const purchase: IWorkspaceEvent = {
                ...event,
                type: ENUM_WORKSPACE_EVENT.PURCHASE_NEEDS_CONFIRMATION,
            };

            const orders = { isActive: true, role: role(SUBJECT.ORDER) };

            const conversations = {
                isActive: true,
                role: role(SUBJECT.CONVERSATION),
            };

            it('sends when both roles are active', async () => {
                const { service, sendAlert } = setup({
                    members: [orders, conversations],
                });

                await service.deliver(purchase, CHAT);

                expect(sendAlert).toHaveBeenCalledTimes(1);
            });

            it.each([
                [
                    'role',
                    {
                        ...conversations,
                        role: { ...conversations.role, isActive: false },
                    },
                ],
                ['member row', { ...conversations, isActive: false }],
            ])('skips when one %s is inactive', async (_, inactive) => {
                const { service, sendAlert } = setup({
                    members: [orders, inactive],
                });

                await service.deliver(purchase, CHAT);

                expect(sendAlert).not.toHaveBeenCalled();
            });
        });

        it.each([
            { status: ENUM_USER_STATUS.BLOCKED },
            { status: ENUM_USER_STATUS.INACTIVE },
            { deleted: true },
        ])('skips a member whose account is %p', async overrides => {
            const { service, sendAlert } = setup({
                link: { user: user('u-1', overrides) },
            });

            await service.deliver(event, CHAT);

            expect(sendAlert).not.toHaveBeenCalled();
        });

        it('always allows the workspace owner', async () => {
            const { service, sendAlert } = setup({
                link: { user: user('owner') },
                members: [],
            });

            await service.deliver(event, CHAT);

            expect(sendAlert).toHaveBeenCalledTimes(1);
        });

        it('sends a platform event to an active super admin', async () => {
            const { service, sendAlert, members } = setup({
                integration: platform(),
                link: { user: superAdmin() },
            });

            await service.deliver(platformEvent, CHAT);

            expect(sendAlert).toHaveBeenCalledTimes(1);
            expect(members.find).not.toHaveBeenCalled();
        });

        it.each([
            { role: { isActive: true, type: ROLE.ADMIN } },
            { role: { isActive: false, type: ROLE.SUPER_ADMIN } },
            { status: ENUM_USER_STATUS.BLOCKED },
        ])(
            'skips an admin link whose user is not an active super admin: %p',
            async overrides => {
                const { service, sendAlert } = setup({
                    integration: platform(),
                    link: { user: superAdmin(overrides) },
                });

                await expect(
                    service.deliver(platformEvent, CHAT)
                ).resolves.toBeUndefined();

                expect(sendAlert).not.toHaveBeenCalled();
            }
        );
    });

    describe('what changed since the fan-out', () => {
        it.each<[string, Parameters<typeof setup>[0], IDestination]>([
            ['bot in ERROR', { integration: { status: STATUS.ERROR } }, CHAT],
            ['bot removed', { integration: { deleted: true } }, CHAT],
            ['link inactive', { link: { status: LINK_STATUS.INACTIVE } }, CHAT],
            ['link removed', { link: { deleted: true } }, CHAT],
            ['event muted', { link: { mutedEvents: [event.type] } }, CHAT],
            [
                'webhook disabled',
                { integration: webhook({ status: STATUS.DISABLED }) },
                HOOK,
            ],
            [
                'webhook removed',
                { integration: webhook({ deleted: true }) },
                HOOK,
            ],
            [
                'webhook unsubscribed',
                { integration: webhook({ config: { events: [] } }) },
                HOOK,
            ],
        ])('skips and resolves: %s', async (_, options, destination) => {
            const { service, sendAlert } = setup(options);

            await expect(
                service.deliver(event, destination)
            ).resolves.toBeUndefined();

            expect(sendAlert).not.toHaveBeenCalled();
        });
    });

    describe('what it loads', () => {
        // The fake ignores `populate`: a relation left out would only show as
        // a crash on an unloaded reference in production.
        it('loads the owner with a webhook', async () => {
            const { service, em } = setup({ integration: webhook() });

            await service.deliver(event, HOOK);

            expect(em.findOne).toHaveBeenCalledWith(
                IntegrationEntity,
                expect.objectContaining({ id: 'int-1' }),
                { populate: ['workspace.owner'] }
            );
        });

        it('loads the owner and the role of the person with a chat', async () => {
            const { service, em, members } = setup();

            await service.deliver(event, CHAT);

            expect(em.findOne).toHaveBeenCalledWith(
                IntegrationChatLinkEntity,
                expect.objectContaining({ id: 'link-1' }),
                { populate: ['integration.workspace.owner', 'user.role'] }
            );
            expect(members.find).toHaveBeenCalledWith(expect.anything(), {
                populate: ['role'],
            });
        });
    });

    describe('when it was repaired while the send was failing', () => {
        const LATER: Row = { failingSince: null, lastError: null };

        it('leaves a bot whose token was replaced alone', async () => {
            const { service, sendAlert, integration, notifications } = setup();

            sendAlert.mockImplementation(async () => {
                Object.assign(integration, { ...LATER, credential: 'new' });
                throw new IntegrationSendError('CREDENTIAL_INVALID', '401');
            });

            await service.deliver(event, CHAT);

            expect(integration).toMatchObject({
                ...LATER,
                status: STATUS.ACTIVE,
            });
            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('records no failure on a bot whose token was replaced', async () => {
            const { service, sendAlert, integration } = setup();

            sendAlert.mockImplementation(async () => {
                Object.assign(integration, { ...LATER, credential: 'new' });
                throw new IntegrationSendError('RETRY', 'Telegram HTTP 502');
            });

            await expect(service.deliver(event, CHAT)).rejects.toThrow(
                'Telegram HTTP 502'
            );

            expect(integration).toMatchObject(LATER);
        });

        it.each([
            ['address', { config: { url: 'https://new.example/hook' } }],
            ['signing secret', { credential: 'new' }],
        ])('keeps a webhook on when its %s changed', async (_, changed) => {
            const since = new Date(NOW.getTime() - 4 * DAY);

            const { service, sendAlert, integration, notifications } = setup({
                integration: webhook({ failingSince: since }),
            });

            sendAlert.mockImplementation(async () => {
                Object.assign(integration, changed);
                throw new IntegrationSendError('RETRY', 'HTTP 500');
            });

            // Still a retry: the next try reads the new address.
            await expect(service.deliver(event, HOOK)).rejects.toThrow(
                'HTTP 500'
            );

            expect(integration.status).toBe(STATUS.ACTIVE);
            expect(integration.lastError).toBeUndefined();
            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('still records a failure when only the events of a webhook changed', async () => {
            const { service, sendAlert, integration } = setup({
                integration: webhook(),
            });

            sendAlert.mockImplementation(async () => {
                integration.config = {
                    url: 'https://shop.example/hook',
                    events: [ENUM_WORKSPACE_EVENT.TOKENS_LOW],
                };
                throw new IntegrationSendError('RETRY', 'HTTP 500');
            });

            await expect(service.deliver(event, HOOK)).rejects.toThrow();

            expect(integration.lastError).toBe('HTTP 500');
        });

        it('does not tell managers about an integration removed meanwhile', async () => {
            const { service, sendAlert, integration, notifications } = setup();

            sendAlert.mockImplementation(async () => {
                integration.deleted = true;
                throw new IntegrationSendError('CREDENTIAL_INVALID', '401');
            });

            await service.deliver(event, CHAT);

            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('keeps a link that now points at another chat', async () => {
            const { service, sendAlert, link } = setup();

            sendAlert.mockImplementation(async () => {
                link.externalChatId = 'chat-2';
                throw new IntegrationSendError('RECIPIENT_GONE', 'blocked');
            });

            await service.deliver(event, CHAT);

            expect(link.status).toBe(LINK_STATUS.ACTIVE);
        });
    });

    describe('when the send fails', () => {
        it('marks the link inactive on RECIPIENT_GONE and resolves', async () => {
            const { service, sendAlert, link, integration, notifications } =
                setup();

            sendAlert.mockRejectedValue(
                new IntegrationSendError('RECIPIENT_GONE', 'blocked')
            );

            await expect(service.deliver(event, CHAT)).resolves.toBeUndefined();

            expect(link.status).toBe(LINK_STATUS.INACTIVE);
            expect(integration.status).toBe(STATUS.ACTIVE);
            expect(integration.failingSince).toBeUndefined();
            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('puts the integration in ERROR on CREDENTIAL_INVALID, sets failingSince and tells managers once', async () => {
            const { service, sendAlert, integration, notifications } = setup({
                managers: [
                    { user: user('manager'), role: role(SUBJECT.WORKSPACE) },
                    { user: user('manager'), role: role(SUBJECT.WORKSPACE) },
                    { user: user('sales'), role: role(SUBJECT.CONVERSATION) },
                    {
                        user: user('blocked', {
                            status: ENUM_USER_STATUS.BLOCKED,
                        }),
                        role: role(SUBJECT.WORKSPACE),
                    },
                    {
                        user: user('off'),
                        role: { ...role(SUBJECT.WORKSPACE), isActive: false },
                    },
                    {
                        user: user('owner'),
                        role: { isActive: true, type: ROLE.WORKSPACE_OWNER },
                    },
                ],
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError(
                    'CREDENTIAL_INVALID',
                    'Telegram HTTP 401'
                )
            );

            // Three deliveries that all read the bot while it was ACTIVE.
            await Promise.all([
                service.deliver(event, CHAT),
                service.deliver(event, CHAT),
                service.deliver(event, CHAT),
            ]);

            expect(sendAlert).toHaveBeenCalledTimes(3);
            expect(integration).toMatchObject({
                status: STATUS.ERROR,
                failingSince: NOW,
                lastError: 'Telegram HTTP 401',
            });
            expect(recipientsOf(notifications.create).sort()).toEqual([
                'manager',
                'owner',
            ]);
            expect(notifications.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: 'integration.notice.credentialInvalid.title|{"name":"Shop bot"}',
                    message: 'integration.notice.credentialInvalid.message',
                    workspace: 'ws-1',
                })
            );
        });

        it('does not tell a member who can only view workspace settings', async () => {
            const withAction = (action: ENUM_POLICY_ACTION) => ({
                ...role(),
                permissions: [{ subject: SUBJECT.WORKSPACE, action: [action] }],
            });

            const { service, sendAlert, notifications } = setup({
                managers: [
                    {
                        user: user('viewer'),
                        role: withAction(ENUM_POLICY_ACTION.READ),
                    },
                    {
                        user: user('editor'),
                        role: withAction(ENUM_POLICY_ACTION.UPDATE),
                    },
                ],
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('CREDENTIAL_INVALID', '401')
            );

            await service.deliver(event, CHAT);

            expect(recipientsOf(notifications.create)).toEqual([
                'owner',
                'editor',
            ]);
        });

        it('tells a manager with several roles once, whichever one covers it', async () => {
            const manager = user('manager');

            const { service, sendAlert, notifications } = setup({
                managers: [
                    { user: manager, role: role(SUBJECT.CONVERSATION) },
                    { user: manager, role: role(SUBJECT.WORKSPACE) },
                    { user: manager, role: role(SUBJECT.WORKSPACE) },
                ],
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('CREDENTIAL_INVALID', '401')
            );

            await service.deliver(event, CHAT);

            expect(recipientsOf(notifications.create)).toEqual([
                'owner',
                'manager',
            ]);
        });

        it.each<[string, ErrorKind]>([
            ['a refused credential', 'CREDENTIAL_INVALID'],
            ['a failure', 'RETRY'],
        ])(
            'records %s in one update, so a success cannot land in between',
            async (_, kind) => {
                const { service, sendAlert, em } = setup();
                sendAlert.mockRejectedValue(
                    new IntegrationSendError(kind, 'failed')
                );

                await service.deliver(event, CHAT).catch(() => undefined);

                expect(em.nativeUpdate).toHaveBeenCalledTimes(1);
            }
        );

        it('keeps the first failingSince when the credential is refused later', async () => {
            const since = new Date(NOW.getTime() - DAY);

            const { service, sendAlert, integration } = setup({
                integration: { failingSince: since },
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('CREDENTIAL_INVALID', '401')
            );

            await service.deliver(event, CHAT);

            expect(integration.failingSince).toEqual(since);
        });

        it('resolves when a manager, or all of them, cannot be told', async () => {
            const first = setup({
                managers: [
                    { user: user('manager'), role: role(SUBJECT.WORKSPACE) },
                ],
            });

            const refused = new IntegrationSendError(
                'CREDENTIAL_INVALID',
                '401'
            );

            first.sendAlert.mockRejectedValue(refused);
            first.notifications.create.mockRejectedValueOnce(new Error('db'));

            await expect(
                first.service.deliver(event, CHAT)
            ).resolves.toBeUndefined();
            expect(first.notifications.create).toHaveBeenCalledTimes(2);

            const second = setup();
            second.sendAlert.mockRejectedValue(refused);
            second.members.findActiveByWorkspace.mockRejectedValue(
                new Error('db')
            );

            await expect(
                second.service.deliver(event, CHAT)
            ).resolves.toBeUndefined();
        });

        it('logs instead of notifying when the platform bot fails', async () => {
            const { service, sendAlert, integration, notifications, members } =
                setup({
                    integration: platform(),
                    link: { user: superAdmin() },
                });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('CREDENTIAL_INVALID', '401')
            );

            await service.deliver(platformEvent, CHAT);

            expect(integration.status).toBe(STATUS.ERROR);
            expect(notifications.create).not.toHaveBeenCalled();
            expect(members.findActiveByWorkspace).not.toHaveBeenCalled();
            expect(Logger.prototype.error).toHaveBeenCalledTimes(1);
        });

        it('records failingSince and rethrows on RETRY', async () => {
            const { service, sendAlert, integration, notifications } = setup({
                integration: webhook(),
            });

            const failure = new IntegrationSendError('RETRY', 'HTTP 500');
            sendAlert.mockRejectedValue(failure);

            await expect(service.deliver(event, HOOK)).rejects.toBe(failure);

            expect(integration).toMatchObject({
                status: STATUS.ACTIVE,
                failingSince: NOW,
                lastError: 'HTTP 500',
            });

            // The next failure keeps the start of the streak.
            jest.setSystemTime(NOW.getTime() + MINUTE);
            sendAlert.mockRejectedValue(
                new IntegrationSendError('RETRY', 'HTTP 502')
            );
            await expect(service.deliver(event, HOOK)).rejects.toThrow(
                'HTTP 502'
            );

            expect(integration).toMatchObject({
                failingSince: NOW,
                lastError: 'HTTP 502',
            });
            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('retries an unknown error without keeping or showing its text', async () => {
            const { service, sendAlert, integration } = setup({
                integration: webhook(),
            });

            sendAlert.mockRejectedValue(
                new SyntaxError('"whsec_leak" is not valid JSON')
            );

            const thrown: unknown = await service
                .deliver(event, HOOK)
                .catch((err: unknown) => err);

            expect(thrown).toMatchObject({ kind: 'RETRY' });
            expect(integration.lastError).toBe('Unexpected error');
            expect(
                JSON.stringify([
                    String(thrown),
                    logged.map(spy => spy.mock.calls),
                ])
            ).not.toContain('whsec_leak');
        });

        it('disables a webhook failing for 3 days and tells managers', async () => {
            const since = new Date(NOW.getTime() - 3 * DAY - MINUTE);

            const { service, sendAlert, integration, notifications } = setup({
                integration: webhook({ failingSince: since }),
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('RETRY', 'HTTP 500')
            );

            await expect(service.deliver(event, HOOK)).resolves.toBeUndefined();

            expect(integration).toMatchObject({
                status: STATUS.DISABLED,
                disabledAt: NOW,
                failingSince: since,
                lastError: 'HTTP 500',
            });
            expect(recipientsOf(notifications.create)).toEqual(['owner']);
            expect(notifications.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: 'integration.notice.webhookDisabled.title|{"name":"ERP"}',
                    message: 'integration.notice.webhookDisabled.message',
                })
            );
        });

        it('tells managers once when several deliveries disable the webhook together', async () => {
            const { service, sendAlert, notifications } = setup({
                integration: webhook({
                    failingSince: new Date(NOW.getTime() - 4 * DAY),
                }),
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('RETRY', 'HTTP 500')
            );

            await Promise.allSettled([
                service.deliver(event, HOOK),
                service.deliver(event, HOOK),
            ]);

            expect(sendAlert).toHaveBeenCalledTimes(2);
            expect(notifications.create).toHaveBeenCalledTimes(1);
        });

        it('keeps a webhook on just under 3 days', async () => {
            const { service, sendAlert, integration } = setup({
                integration: webhook({
                    failingSince: new Date(NOW.getTime() - 3 * DAY + MINUTE),
                }),
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('RETRY', 'HTTP 500')
            );

            await expect(service.deliver(event, HOOK)).rejects.toThrow();

            expect(integration.status).toBe(STATUS.ACTIVE);
        });

        it('never disables a Telegram bot for failing', async () => {
            const since = new Date(NOW.getTime() - 10 * DAY);

            const { service, sendAlert, integration, notifications } = setup({
                integration: { failingSince: since },
            });

            sendAlert.mockRejectedValue(
                new IntegrationSendError('RETRY', 'Telegram HTTP 502')
            );

            await expect(service.deliver(event, CHAT)).rejects.toThrow();

            expect(integration).toMatchObject({
                status: STATUS.ACTIVE,
                failingSince: since,
                lastError: 'Telegram HTTP 502',
            });
            expect(notifications.create).not.toHaveBeenCalled();
        });
    });

    describe('when the send works', () => {
        it('clears failingSince after a success', async () => {
            const { service, integration } = setup({
                integration: webhook({
                    failingSince: new Date(NOW.getTime() - DAY),
                    lastError: 'HTTP 500',
                }),
            });

            await service.deliver(event, HOOK);

            expect(integration).toMatchObject({
                failingSince: null,
                lastError: null,
                lastSuccessAt: NOW,
            });
        });

        it('does not send twice because the success was not saved', async () => {
            const { service, em, sendAlert } = setup();
            em.nativeUpdate.mockRejectedValue(new Error('db down'));

            // A rejection here would make the queue repeat the alert.
            await expect(service.deliver(event, CHAT)).resolves.toBeUndefined();

            expect(sendAlert).toHaveBeenCalledTimes(1);
        });
    });

    describe('the link', () => {
        const urlFor = async (
            sent: IWorkspaceEvent,
            config: Record<string, string>
        ) => {
            const { service, sendAlert } = setup({
                config,
                ...(sent.workspaceId === null && {
                    integration: platform(),
                    link: { user: superAdmin() },
                }),
            });

            await service.deliver(sent, CHAT);
            expect(sendAlert).toHaveBeenCalledTimes(1);

            return (sendAlert.mock.calls[0] as unknown[])[3];
        };

        const home = { 'home.url': 'https://app.example/' };

        it('builds the link of a workspace event from home.url', async () => {
            await expect(urlFor(event, home)).resolves.toBe(
                'https://app.example/shop/conversations/c-1'
            );
        });

        it('sends the link of a platform event as it is', async () => {
            await expect(urlFor(platformEvent, home)).resolves.toBe(
                'https://admin.example/waitlist'
            );
        });

        it('has no link without a base url or an action', async () => {
            await expect(urlFor(event, {})).resolves.toBeUndefined();
            await expect(
                urlFor({ ...event, actionUrl: undefined }, home)
            ).resolves.toBeUndefined();
            await expect(
                urlFor({ ...platformEvent, actionUrl: undefined }, home)
            ).resolves.toBeUndefined();
        });
    });

    it('passes a webhook no chat id', async () => {
        const { service, sendAlert } = setup({ integration: webhook() });

        await service.deliver(event, HOOK);

        expect(sendAlert).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'int-1' }),
            null,
            event,
            'https://app.example/shop/conversations/c-1'
        );
    });
});
