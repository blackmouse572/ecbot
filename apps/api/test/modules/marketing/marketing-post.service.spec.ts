import {
    BadRequestException,
    ConflictException,
    NotFoundException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import {
    MARKETING_POST_QUEUE,
    MARKETING_POST_TASK_PREFIX,
} from 'src/modules/marketing/constants/marketing-post.constant';
import {
    ENUM_MARKETING_POST_PROCESS,
    ENUM_MARKETING_POST_STATUS as S,
    ENUM_MARKETING_POST_TARGET_STATUS as T,
} from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostService } from 'src/modules/marketing/services/marketing-post.service';

const NOW = new Date('2026-12-03T06:00:00Z');
const LATER = new Date('2026-12-09T13:00:00Z');

const page = { id: 'a-fb', type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE };
const insta = { id: 'a-ig', type: ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE };
const zalo = { id: 'a-zalo', type: ENUM_ACCOUNT_TYPE.ZALO_PAGE };

function makeService(accounts: unknown[] = [page, insta], post?: any) {
    const posts = {
        create: jest.fn(async (data: any) => ({ id: 'p1', ...data })),
        save: jest.fn(async (p: any) => p),
        delete: jest.fn(async () => undefined),
        findOne: jest.fn(async () => post ?? null),
        getEntityManager: () => ({
            getReference: (_entity: unknown, id: string) => ({ id }),
        }),
    };
    const targets = {
        deleteMany: jest.fn(async () => undefined),
        createMany: jest.fn(async () => undefined),
        updateRaw: jest.fn(async () => 1),
        getTotal: jest.fn(async () => 0),
    };
    const accountRepo = { find: jest.fn(async () => accounts) };
    const tasks = {
        enqueue: jest.fn(async () => undefined),
        deleteTask: jest.fn(async () => undefined),
    };
    const service = new MarketingPostService(
        posts as any,
        targets as any,
        accountRepo as any,
        tasks as any
    );
    jest.useFakeTimers().setSystemTime(NOW);
    return { service, posts, targets, accountRepo, tasks };
}

const save = (over: Record<string, unknown> = {}) => ({
    text: 'Hộp quà Tết 3 món, giảm 15%',
    imageUrls: ['https://cdn.example.com/a.jpg'],
    variants: {},
    accountIds: ['a-fb', 'a-ig'],
    draft: false,
    ...over,
});

afterEach(() => jest.useRealTimers());

describe('MarketingPostService.create', () => {
    it('schedules the post with one target per account and queues it for its time', async () => {
        const { service, posts, targets, tasks, accountRepo } = makeService();
        const post = await service.create(
            'ws1',
            save({ publishAt: LATER }),
            'u1'
        );

        expect(accountRepo.find).toHaveBeenCalledWith({
            id: { $in: ['a-fb', 'a-ig'] },
            workspace: { id: 'ws1' },
        });
        expect(posts.create).toHaveBeenCalledWith(
            expect.objectContaining({
                workspace: { id: 'ws1' },
                status: S.SCHEDULED,
                scheduledAt: LATER,
                createdBy: { id: 'u1' },
            })
        );
        expect(targets.createMany).toHaveBeenCalledWith([
            { post, account: page, status: T.PENDING },
            { post, account: insta, status: T.PENDING },
        ]);
        expect(tasks.enqueue).toHaveBeenCalledWith(
            MARKETING_POST_QUEUE,
            ENUM_MARKETING_POST_PROCESS.PUBLISH,
            { postId: post.id },
            {
                taskName: expect.stringMatching(
                    new RegExp(
                        `^${MARKETING_POST_TASK_PREFIX}p1-[0-9a-f-]{36}$`
                    )
                ),
                scheduleTime: LATER,
            }
        );
    });

    it('posts now when no time is given', async () => {
        const { service, posts, tasks } = makeService();
        await service.create('ws1', save(), 'u1');
        expect(posts.create.mock.calls[0][0].scheduledAt).toEqual(NOW);
        expect(tasks.enqueue).toHaveBeenCalled();
    });

    it('keeps a draft without queueing it', async () => {
        const { service, posts, tasks } = makeService();
        await service.create('ws1', save({ draft: true }), 'u1');
        expect(posts.create.mock.calls[0][0]).toMatchObject({
            status: S.DRAFT,
            scheduledAt: null,
        });
        expect(tasks.enqueue).not.toHaveBeenCalled();
    });

    it('refuses an account from another workspace or a channel it cannot post to', async () => {
        const missing = makeService([page]);
        await expect(
            missing.service.create('ws1', save(), 'u1')
        ).rejects.toBeInstanceOf(NotFoundException);

        const unsupported = makeService([page, zalo]);
        await expect(
            unsupported.service.create(
                'ws1',
                save({ accountIds: ['a-fb', 'a-zalo'] }),
                'u1'
            )
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('needs a picture for Instagram and a past time is refused', async () => {
        const { service } = makeService();
        await expect(
            service.create('ws1', save({ imageUrls: [] }), 'u1')
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
            service.create(
                'ws1',
                save({ publishAt: new Date('2026-12-01T00:00:00Z') }),
                'u1'
            )
        ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('text over a channel limit needs that channel its own version', async () => {
        const threads = { id: 'a-th', type: ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT };
        const long = 'x'.repeat(600);
        const { service } = makeService([threads]);
        await expect(
            service.create(
                'ws1',
                save({ text: long, accountIds: ['a-th'] }),
                'u1'
            )
        ).rejects.toBeInstanceOf(BadRequestException);
        await expect(
            service.create(
                'ws1',
                save({
                    text: long,
                    accountIds: ['a-th'],
                    variants: { THREADS: 'Ngắn gọn cho Threads' },
                }),
                'u1'
            )
        ).resolves.toBeDefined();
    });

    it('a post that cannot be queued is kept as a draft and the shop is told', async () => {
        const { service, posts, tasks } = makeService();
        tasks.enqueue.mockRejectedValueOnce(new Error('queue down'));
        await expect(
            service.create('ws1', save(), 'u1')
        ).rejects.toBeInstanceOf(ServiceUnavailableException);
        expect(posts.save).toHaveBeenCalledWith(
            expect.objectContaining({ status: S.DRAFT, scheduledAt: null })
        );
    });

    it('a draft may have no accounts yet, a post to publish may not', async () => {
        const { service } = makeService([]);
        await expect(
            service.create('ws1', save({ accountIds: [], draft: true }), 'u1')
        ).resolves.toBeDefined();
        await expect(
            service.create('ws1', save({ accountIds: [] }), 'u1')
        ).rejects.toBeInstanceOf(BadRequestException);
    });
});

describe('MarketingPostService.update / remove / retry', () => {
    const scheduled = () => ({
        id: 'p1',
        status: S.SCHEDULED,
        scheduledAt: LATER,
        targets: { removeAll: jest.fn(), add: jest.fn() },
    });

    it('moves a scheduled post with a fresh task; the old one finds nothing due', async () => {
        const post = scheduled();
        const { service, tasks } = makeService([page, insta], post);
        const moved = new Date('2026-12-10T13:00:00Z');
        await service.update('p1', 'ws1', save({ publishAt: moved }), 'u1');
        await service.update('p1', 'ws1', save({ publishAt: moved }), 'u1');

        expect(tasks.deleteTask).not.toHaveBeenCalled();
        const names = tasks.enqueue.mock.calls.map((c: any[]) => c[3].taskName);
        expect(new Set(names).size).toBe(2);
        expect(tasks.enqueue).toHaveBeenCalledWith(
            MARKETING_POST_QUEUE,
            ENUM_MARKETING_POST_PROCESS.PUBLISH,
            { postId: 'p1' },
            expect.objectContaining({ scheduleTime: moved })
        );
        expect(post.scheduledAt).toEqual(moved);
    });

    it('approving a suggestion schedules it and queues it for its time', async () => {
        const post = { ...scheduled(), status: S.SUGGESTED };
        const { service, tasks } = makeService([page, insta], post);
        await service.update('p1', 'ws1', save({ publishAt: LATER }), 'u1');

        expect(post.status).toBe(S.SCHEDULED);
        expect(tasks.enqueue).toHaveBeenCalledWith(
            MARKETING_POST_QUEUE,
            ENUM_MARKETING_POST_PROCESS.PUBLISH,
            { postId: 'p1' },
            expect.objectContaining({ scheduleTime: LATER })
        );
    });

    it('does not edit a post that went out', async () => {
        const { service } = makeService([page], {
            ...scheduled(),
            status: S.PUBLISHED,
        });
        await expect(
            service.update('p1', 'ws1', save(), 'u1')
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it('does not edit a post some accounts already have, after a partial Thử lại', async () => {
        const { service, targets } = makeService([page], scheduled());
        targets.getTotal.mockResolvedValueOnce(1);
        await expect(
            service.update('p1', 'ws1', save(), 'u1')
        ).rejects.toBeInstanceOf(ConflictException);
        expect(targets.deleteMany).not.toHaveBeenCalled();
    });

    it('removes a scheduled post', async () => {
        const { service, posts } = makeService([], scheduled());
        await service.remove('p1', 'ws1');
        expect(posts.delete).toHaveBeenCalledWith({ id: 'p1' });
    });

    it('Thử lại sends only the failed accounts again, now', async () => {
        const post = { ...scheduled(), status: S.FAILED };
        const { service, targets, tasks } = makeService([], post);
        await service.retry('p1', 'ws1');

        expect(targets.updateRaw).toHaveBeenCalledWith(
            { post: { id: 'p1' }, status: T.FAILED },
            { status: T.PENDING, error: null, errorCode: null }
        );
        expect(post).toMatchObject({ status: S.SCHEDULED, scheduledAt: NOW });
        expect(tasks.enqueue).toHaveBeenCalled();
    });

    it('only a failed post can be retried', async () => {
        const { service } = makeService([], scheduled());
        await expect(service.retry('p1', 'ws1')).rejects.toBeInstanceOf(
            ConflictException
        );
    });
});

describe('MarketingPostService.createSuggestion', () => {
    it('keeps a suggestion with its reason and time, without queueing it', async () => {
        const { service, posts, targets, tasks } = makeService();
        const post = await service.createSuggestion(
            'ws1',
            { text: 'Bài 1', reason: 'Sản phẩm mới', scheduledAt: LATER },
            [page] as any
        );

        expect(posts.create).toHaveBeenCalledWith(
            expect.objectContaining({
                workspace: { id: 'ws1' },
                text: 'Bài 1',
                reason: 'Sản phẩm mới',
                status: S.SUGGESTED,
                scheduledAt: LATER,
            })
        );
        expect(targets.createMany).toHaveBeenCalledWith([
            { post, account: page, status: T.PENDING },
        ]);
        expect(tasks.enqueue).not.toHaveBeenCalled();
    });
});

describe('MarketingPostService.mapList', () => {
    it('shows who made the post without any of their private fields', () => {
        const { service } = makeService();
        const [dto] = service.mapList([
            {
                id: 'p1',
                text: 'Bài 1',
                imageUrls: [],
                variants: {},
                status: S.DRAFT,
                createdBy: {
                    id: 'u1',
                    name: 'Ngọc Lan',
                    username: 'ngoclan',
                    email: 'lan@lumi.vn',
                    password: 'hash',
                    salt: 'salt',
                },
                targets: { getItems: () => [] },
            },
        ] as any);

        expect({ ...dto.createdBy }).toEqual({
            id: 'u1',
            name: 'Ngọc Lan',
            username: 'ngoclan',
            email: 'lan@lumi.vn',
        });
        expect(dto.createdById).toBe('u1');
    });
});
