import { ServiceUnavailableException } from '@nestjs/common';
import {
    ENUM_ACCOUNT_STATUS,
    ENUM_ACCOUNT_TYPE,
} from 'src/modules/account/enums/account.enum';
import {
    ENUM_MARKETING_POST_ERROR as E,
    ENUM_MARKETING_POST_PLATFORM as P,
    ENUM_MARKETING_POST_STATUS as S,
    ENUM_MARKETING_POST_TARGET_STATUS as T,
} from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostPublishError } from 'src/modules/marketing/utils/marketing-post-publish-error.util';
import { MarketingPostPublishService } from 'src/modules/marketing/services/marketing-post-publish.service';

const NOW = new Date('2026-12-09T13:00:00Z');

const account = (
    id: string,
    type: ENUM_ACCOUNT_TYPE,
    status = ENUM_ACCOUNT_STATUS.ACTIVE
) => ({
    id,
    type,
    status,
    name: id,
});

function target(acc: ReturnType<typeof account>, status = T.PENDING) {
    return { account: acc, status } as any;
}

function makePost(targets: any[]) {
    return {
        id: 'p1',
        status: S.PUBLISHING,
        text: 'Hộp quà Tết giảm 15%',
        imageUrls: ['https://cdn.example.com/a.jpg'],
        variants: { [P.THREADS]: 'Tết này tặng da khoẻ' },
        targets: { getItems: () => targets },
    } as any;
}

function makeService(post: any, claimed = true) {
    const posts = {
        claimPublish: jest.fn(async () => claimed),
        findOne: jest.fn(async () => post),
        save: jest.fn(async (p: any) => p),
    };
    const facebook = {
        platform: P.FACEBOOK,
        publish: jest.fn(async () => ({
            remoteId: 'fb_1',
            permalink: 'https://facebook.com/fb_1',
        })),
    };
    const threads = {
        platform: P.THREADS,
        publish: jest.fn(async () => {
            throw new Error('Threads: token expired');
        }),
    };
    const notice = { failed: jest.fn(async () => undefined) };
    jest.useFakeTimers().setSystemTime(NOW);
    return {
        service: new MarketingPostPublishService(
            posts as any,
            [facebook, threads],
            notice as any
        ),
        posts,
        facebook,
        threads,
        notice,
    };
}

afterEach(() => jest.useRealTimers());

describe('MarketingPostPublishService.publish', () => {
    it('posts to each account with its channel version, and records what came back', async () => {
        const fb = target(account('a-fb', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE));
        const post = makePost([fb]);
        const { service, facebook, posts } = makeService(post);
        await service.publish('p1');

        expect(posts.claimPublish).toHaveBeenCalledWith('p1', NOW);
        expect(facebook.publish).toHaveBeenCalledWith(fb.account, {
            text: 'Hộp quà Tết giảm 15%',
            imageUrls: ['https://cdn.example.com/a.jpg'],
        });
        expect(fb).toMatchObject({
            status: T.PUBLISHED,
            remoteId: 'fb_1',
            permalink: 'https://facebook.com/fb_1',
            publishedAt: NOW,
            error: null,
        });
        expect(post).toMatchObject({ status: S.PUBLISHED, publishedAt: NOW });
        expect(posts.save).toHaveBeenCalledWith(post);
    });

    it('tells the team when a post fails, and stays quiet when it goes out', async () => {
        const fb = target(account('a-fb', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE));
        const ok = makeService(makePost([fb]));
        await ok.service.publish('p1');
        expect(ok.notice.failed).not.toHaveBeenCalled();

        const th = target(account('a-th', ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT));
        const post = makePost([th]);
        const bad = makeService(post);
        await bad.service.publish('p1');
        expect(bad.notice.failed).toHaveBeenCalledWith(post);
    });

    it('one account failing marks the post failed and keeps the reason', async () => {
        const fb = target(account('a-fb', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE));
        const th = target(account('a-th', ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT));
        const post = makePost([fb, th]);
        const { service, threads } = makeService(post);
        await service.publish('p1');

        expect(threads.publish).toHaveBeenCalledWith(th.account, {
            text: 'Tết này tặng da khoẻ',
            imageUrls: ['https://cdn.example.com/a.jpg'],
        });
        expect(fb.status).toBe(T.PUBLISHED);
        expect(th).toMatchObject({
            status: T.FAILED,
            error: 'Threads: token expired',
            errorCode: E.FAILED,
        });
        expect(post.status).toBe(S.FAILED);
    });

    it('fails an account on a channel with no publisher yet, or one that is disconnected', async () => {
        const tg = target(account('a-tg', ENUM_ACCOUNT_TYPE.TELEGRAM_BOT));
        const off = target(
            account(
                'a-off',
                ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
                ENUM_ACCOUNT_STATUS.INACTIVE
            )
        );
        const { service, facebook } = makeService(makePost([tg, off]));
        await service.publish('p1');

        expect(tg).toMatchObject({ status: T.FAILED, errorCode: E.FAILED });
        expect(off).toMatchObject({
            status: T.FAILED,
            errorCode: E.NOT_CONNECTED,
        });
        expect(facebook.publish).not.toHaveBeenCalled();
    });

    it('skips accounts already done, so Thử lại does not post twice', async () => {
        const fb = target(
            account('a-fb', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE),
            T.PUBLISHED
        );
        const { service, facebook } = makeService(makePost([fb]));
        await service.publish('p1');
        expect(facebook.publish).not.toHaveBeenCalled();
    });

    it('does nothing when the post is not due', async () => {
        const post = { ...makePost([]), status: S.SCHEDULED };
        const { service, posts } = makeService(post, false);
        await service.publish('p1');
        expect(posts.save).not.toHaveBeenCalled();
    });

    it('asks Cloud Tasks to retry while another run is publishing it', async () => {
        const { service, posts } = makeService(makePost([]), false);
        await expect(service.publish('p1')).rejects.toBeInstanceOf(
            ServiceUnavailableException
        );
        expect(posts.save).not.toHaveBeenCalled();
    });

    it('a run that breaks mid-way hands the post to Thử lại instead of leaving it stuck', async () => {
        const fb = target(account('a-fb', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE));
        const fb2 = target(account('a-fb2', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE));
        const post = makePost([fb, fb2]);
        const { service, posts, facebook } = makeService(post);
        posts.save.mockRejectedValueOnce(new Error('db blip'));
        await service.publish('p1');

        expect(facebook.publish).toHaveBeenCalledTimes(1);
        expect(fb.status).toBe(T.PUBLISHED);
        expect(fb2).toMatchObject({
            status: T.FAILED,
            error: 'Posting stopped. Try again.',
        });
        expect(post.status).toBe(S.FAILED);
    });

    it('keeps the kind of failure a publisher reports, so the app offers Bật đăng bài', async () => {
        const fb = target(account('a-fb', ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE));
        const { service, facebook } = makeService(makePost([fb]));
        facebook.publish.mockRejectedValueOnce(
            new MarketingPostPublishError(
                E.NEEDS_PERMISSION,
                'Facebook: (#200) pages_manage_posts is required'
            )
        );
        await service.publish('p1');
        expect(fb).toMatchObject({
            status: T.FAILED,
            errorCode: E.NEEDS_PERMISSION,
        });
    });
});
