import { MetadataStorage } from '@mikro-orm/core';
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

    function expectNoSecrets(payload: unknown) {
        const json = JSON.stringify(payload);
        for (const leaked of [
            SECRETS.password,
            SECRETS.salt,
            SECRETS.mfaSecret,
            SECRETS.mfaPendingSecret,
            SECRETS.mfaRecoveryCodes[0],
        ]) {
            expect(json).not.toContain(leaked);
        }
        expect(json).not.toContain('password');
        expect(json).not.toContain('salt');
        expect(json).not.toContain('mfa');
    }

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

// A raw user entity serializes through MikroORM's toJSON, which skips
// `hidden` properties. That is what keeps a populated owner/sender/createdBy
// from leaking on any endpoint that returns an entity as it is.
describe('UserEntity secrets', () => {
    it.each([
        'password',
        'salt',
        'mfaSecret',
        'mfaPendingSecret',
        'mfaRecoveryCodes',
        'mfaLastTimeStep',
    ])('hides %s from serialization', property => {
        // The global jest setup stubs this module, so load the real class.
        const { UserEntity } = jest.requireActual(
            '@app/modules/user/repository/entities/user.entity'
        );
        const meta = MetadataStorage.getMetadataFromDecorator(UserEntity);
        expect(meta.properties[property].hidden).toBe(true);
    });
});
