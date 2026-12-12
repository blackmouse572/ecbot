jest.unmock('@app/modules/user/repository/entities/user.entity');

import { MikroORM } from '@mikro-orm/postgresql';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { NotificationSharedController } from '../../../src/modules/notification/controllers/notification.shared.controller';
import {
    NotificationPriority,
    NotificationStatus,
    NotificationType,
} from '../../../src/modules/notification/enums/notification.enum';
import { NotificationService } from '../../../src/modules/notification/services/notification.service';

// The bell lists a user's notifications. Each row points at a recipient and a
// sender, both full user rows. A raw entity response leaked their password
// hash, salt and MFA secrets to anyone who opened the list. Rows must carry
// only what the bell renders.

const SECRETS = {
    password: '$2b$10$leakedPasswordHash',
    salt: 'leaked-salt',
    mfaSecret: 'leaked-mfa-secret',
    mfaPendingSecret: 'leaked-mfa-pending',
    mfaRecoveryCodes: ['leaked-recovery-code'],
};

function user(id: string, email: string) {
    return {
        id,
        email,
        name: email,
        ...SECRETS,
        passwordAttempt: 3,
        mfaEnabled: true,
    };
}

function row() {
    return {
        id: 'n-1',
        title: 'Cuộc trò chuyện cần bạn',
        message: 'Khách muốn gặp nhân viên',
        type: NotificationType.INVITATION,
        priority: NotificationPriority.HIGH,
        status: NotificationStatus.UNREAD,
        metadata: {
            actionUrl: '/shop/conversations/c-1',
            actionText: 'Xem',
            data: { conversationId: 'c-1' },
        },
        recipient: user('u-1', 'owner@shop.vn'),
        sender: user('u-2', 'inviter@shop.vn'),
        createdAt: new Date('2026-12-12T01:00:00.000Z'),
        readAt: undefined,
        tags: [],
        deleted: false,
    };
}

function expectNoSecrets(payload: unknown) {
    const json =
        typeof payload === 'string' ? payload : JSON.stringify(payload);

    for (const leaked of [
        SECRETS.password,
        SECRETS.salt,
        SECRETS.mfaSecret,
        SECRETS.mfaPendingSecret,
        SECRETS.mfaRecoveryCodes[0],
    ]) {
        expect(json).not.toContain(leaked);
    }

    for (const field of [
        'password',
        'salt',
        'mfaSecret',
        'mfaPendingSecret',
        'mfaRecoveryCodes',
        'mfaLastTimeStep',
    ]) {
        expect(json).not.toContain(`"${field}"`);
    }
}

describe('NotificationSharedController list responses', () => {
    const repository = {
        find: jest.fn(),
        getTotal: jest.fn(),
        countUnreadByRecipient: jest.fn(),
    };
    const paginationService = { totalPage: jest.fn().mockReturnValue(1) };
    let controller: NotificationSharedController;

    beforeEach(() => {
        jest.clearAllMocks();
        repository.find.mockResolvedValue([row()]);
        repository.getTotal.mockResolvedValue(1);
        const service = new NotificationService(
            repository as any,
            paginationService as any,
            {} as any,
            {} as any
        );
        controller = new NotificationSharedController(
            service,
            paginationService as any,
            {} as any
        );
    });

    const paging = {
        _limit: 20,
        _offset: 0,
        _order: { createdAt: 'DESC' },
        _search: {},
    } as any;

    it('GET /notification/list does not leak user secrets', async () => {
        const result = await controller.list(
            { id: 'u-1' } as any,
            paging,
            undefined as any
        );

        expectNoSecrets(result);
    });

    it('GET /notification/list/unread does not leak user secrets', async () => {
        const result = await controller.listUnread(
            { id: 'u-1' } as any,
            paging
        );

        expectNoSecrets(result);
    });

    it('still returns what the bell renders', async () => {
        const result = await controller.list(
            { id: 'u-1' } as any,
            paging,
            undefined as any
        );

        expect(result.data).toHaveLength(1);
        expect(result.data[0]).toMatchObject({
            id: 'n-1',
            title: 'Cuộc trò chuyện cần bạn',
            message: 'Khách muốn gặp nhân viên',
            type: NotificationType.INVITATION,
            priority: NotificationPriority.HIGH,
            status: NotificationStatus.UNREAD,
            metadata: {
                actionUrl: '/shop/conversations/c-1',
                actionText: 'Xem',
                data: { conversationId: 'c-1' },
            },
        });
        expect(result.data[0].createdAt).toEqual(
            new Date('2026-12-12T01:00:00.000Z')
        );
    });
});

// The global jest setup stubs the user entity, and most specs never boot the
// ORM. A raw entity serializes through MikroORM's toJSON, which only exists
// once metadata is discovered, so these specs discover the real entities and
// check the JSON a response would carry.
function entityFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entityFiles(path);
        return entry.name.endsWith('.entity.ts') ? [path] : [];
    });
}

describe('raw entities that embed a user', () => {
    let orm: MikroORM;

    beforeAll(() => {
        const entities = entityFiles(join(__dirname, '../../../src')).flatMap(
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

    function realUser() {
        const { UserEntity } = jest.requireActual(
            '@app/modules/user/repository/entities/user.entity'
        );
        const user = new UserEntity();
        Object.assign(user, {
            name: 'Owner',
            email: 'owner@shop.vn',
            ...SECRETS,
            mfaLastTimeStep: 987654321,
        });

        return user;
    }

    it('serializes a user without its secrets', () => {
        const json = JSON.stringify(realUser());

        expect(json).toContain('owner@shop.vn');
        expectNoSecrets(json);
        expect(json).not.toContain('987654321');
    });

    it('serializes a workspace details response without its owner secrets', () => {
        // GET /:workspace returns the guard's workspace with `owner` populated.
        const { WorkspaceEntity } = jest.requireActual(
            '@app/modules/workspace/repository/entities/workspace.entity'
        );
        const workspace = new WorkspaceEntity();
        Object.assign(workspace, { name: 'Shop', owner: realUser() });

        const json = JSON.stringify({ data: workspace });

        expect(json).toContain('owner@shop.vn');
        expectNoSecrets(json);
    });

    it('still lets code read and write the hidden fields', () => {
        const user = realUser();
        user.password = 'new-hash';

        expect(user.password).toBe('new-hash');
        expect(user.salt).toBe(SECRETS.salt);
    });
});
