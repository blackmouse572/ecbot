import { NotificationType } from 'src/modules/notification/enums/notification.enum';
import { ENUM_MARKETING_POST_TARGET_STATUS as T } from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostNoticeService } from 'src/modules/marketing/services/marketing-post-notice.service';
import {
    ENUM_POLICY_ROLE_TYPE,
    ENUM_POLICY_SUBJECT,
} from 'src/modules/policy/enums/policy.enum';

describe('MarketingPostNoticeService', () => {
    const notificationService = { create: jest.fn() };
    const workspaceMemberRepository = { findActiveByWorkspace: jest.fn() };
    const messageService = {
        setMessage: jest.fn(
            (key: string, opts?: { properties?: Record<string, string> }) =>
                opts?.properties
                    ? `${key} ${JSON.stringify(opts.properties)}`
                    : key
        ),
    };
    const cloudTasksClient = { enqueue: jest.fn() };
    const service = new MarketingPostNoticeService(
        notificationService as any,
        workspaceMemberRepository as any,
        messageService as any,
        cloudTasksClient as any
    );

    const member = (id: string, role: Record<string, any>) => ({
        user: { id, email: `${id}@lumi.test`, name: id, status: 'ACTIVE' },
        workspace: { slug: 'lumi' },
        role: { isActive: true, ...role },
    });
    const post = {
        id: 'p1',
        workspace: { id: 'w1' },
        text: 'Hộp quà Tết giảm 15%',
        targets: {
            getItems: () => [
                { status: T.PUBLISHED, account: { name: 'Lumi Page' } },
                {
                    status: T.FAILED,
                    account: {
                        name: 'Lumi Threads',
                        chatbot: { primaryLanguage: 'vi' },
                    },
                },
                { status: T.FAILED, account: { name: 'Lumi IG' } },
            ],
        },
    } as any;

    beforeEach(() => {
        jest.clearAllMocks();
        notificationService.create.mockResolvedValue({});
        cloudTasksClient.enqueue.mockResolvedValue(undefined);
        workspaceMemberRepository.findActiveByWorkspace.mockResolvedValue([
            member('owner', { type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER }),
            member('marketer', {
                permissions: [{ subject: ENUM_POLICY_SUBJECT.MARKETING }],
            }),
            member('support', {
                permissions: [{ subject: ENUM_POLICY_SUBJECT.CONVERSATION }],
            }),
        ]);
    });

    it('tells members who can see Tiếp thị which accounts failed, with a link to the failed posts', async () => {
        await service.failed(post);

        expect(
            workspaceMemberRepository.findActiveByWorkspace
        ).toHaveBeenCalledWith('w1');
        const calls = notificationService.create.mock.calls.map(c => c[0]);
        expect(calls.map(c => c.recipient)).toEqual(['owner', 'marketer']);
        expect(calls[0]).toMatchObject({
            type: NotificationType.ERROR,
            message: expect.stringContaining('Lumi Threads, Lumi IG'),
            metadata: {
                actionUrl: '/lumi/marketing/posts?view=list&tab=FAILED',
                data: { kind: 'post_failed', postId: 'p1' },
            },
        });
    });

    it('emails each member in the shop language, quoting the post', async () => {
        await service.failed({ ...post, text: 'x'.repeat(300) });

        const calls = cloudTasksClient.enqueue.mock.calls;
        expect(calls.map(c => c[2].send.email)).toEqual([
            'owner@lumi.test',
            'marketer@lumi.test',
        ]);
        expect(calls[0][0]).toBe('email');
        expect(calls[0][1]).toBe('MARKETING_POST_FAILED');
        expect(calls[0][2].data).toEqual({
            accounts: 'Lumi Threads, Lumi IG',
            postText: 'x'.repeat(160),
            postsUrl: '/lumi/marketing/posts?view=list&tab=FAILED',
            language: 'vi',
        });
        expect(messageService.setMessage).toHaveBeenCalledWith(
            'marketingPost.notification.failed.title',
            { customLanguage: 'vi' }
        );
    });

    it('skips the email for a member who is not active or has no address', async () => {
        workspaceMemberRepository.findActiveByWorkspace.mockResolvedValue([
            {
                ...member('owner', {
                    type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER,
                }),
                user: { id: 'owner', email: 'o@lumi.test', status: 'INACTIVE' },
            },
        ]);
        await service.failed(post);
        expect(notificationService.create).toHaveBeenCalledTimes(1);
        expect(cloudTasksClient.enqueue).not.toHaveBeenCalled();
    });

    it('tells a member once even when two of their roles cover Tiếp thị', async () => {
        workspaceMemberRepository.findActiveByWorkspace.mockResolvedValue([
            member('owner', { type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER }),
            member('owner', {
                permissions: [{ subject: ENUM_POLICY_SUBJECT.MARKETING }],
            }),
        ]);
        await service.failed(post);
        expect(notificationService.create).toHaveBeenCalledTimes(1);
    });

    it('never throws, so a failed notice cannot undo the post result', async () => {
        workspaceMemberRepository.findActiveByWorkspace.mockRejectedValue(
            new Error('db down')
        );
        await expect(service.failed(post)).resolves.toBeUndefined();

        workspaceMemberRepository.findActiveByWorkspace.mockResolvedValue([
            member('owner', { type: ENUM_POLICY_ROLE_TYPE.WORKSPACE_OWNER }),
        ]);
        notificationService.create.mockRejectedValue(new Error('push down'));
        await expect(service.failed(post)).resolves.toBeUndefined();
    });
});
