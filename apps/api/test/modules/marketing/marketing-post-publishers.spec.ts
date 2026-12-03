import { AxiosError, AxiosHeaders } from 'axios';
import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import { ENUM_MARKETING_POST_ERROR as E } from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostFacebookPublisher } from 'src/modules/marketing/publishers/marketing-post-facebook.publisher';
import { MarketingPostInstagramPublisher } from 'src/modules/marketing/publishers/marketing-post-instagram.publisher';
import { MarketingPostTelegramPublisher } from 'src/modules/marketing/publishers/marketing-post-telegram.publisher';
import { MarketingPostThreadsPublisher } from 'src/modules/marketing/publishers/marketing-post-threads.publisher';

const accountService = { decryptToken: (t: string) => `plain-${t}` };
const config = { get: () => undefined };

function http(
    post: (url: string, body: any) => any,
    get: (url: string, opts: any) => any = () => ({})
) {
    return {
        axiosRef: {
            post: jest.fn(async (url: string, body: any) => ({
                data: post(url, body),
            })),
            get: jest.fn(async (url: string, opts: any) => ({
                data: get(url, opts),
            })),
        },
    };
}

const form = (body: URLSearchParams) => Object.fromEntries(body.entries());

function graphError(status: number, code: number, message: string) {
    const err = new AxiosError('fail');
    err.response = {
        status,
        data: { error: { code, message } },
        statusText: '',
        headers: {},
        config: { headers: new AxiosHeaders() },
    };
    return err;
}

const page = {
    id: 'a1',
    externalId: 'PAGE1',
    accessToken: 'tok',
    type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
} as any;

describe('MarketingPostFacebookPublisher', () => {
    it('posts text to the Page feed with the Page token', async () => {
        const h = http(() => ({ id: 'PAGE1_9' }));
        const pub = new MarketingPostFacebookPublisher(
            h as any,
            accountService as any,
            config as any
        );
        const out = await pub.publish(page, {
            text: 'Xin chào',
            imageUrls: [],
        });

        const [url, body] = h.axiosRef.post.mock.calls[0];
        expect(url).toMatch(/\/PAGE1\/feed$/);
        expect(form(body)).toEqual({
            message: 'Xin chào',
            access_token: 'plain-tok',
        });
        expect(out).toEqual({
            remoteId: 'PAGE1_9',
            permalink: 'https://www.facebook.com/PAGE1_9',
        });
    });

    it('one picture is a photo post, several are attached to one feed post', async () => {
        const one = http(() => ({ id: 'ph1', post_id: 'PAGE1_1' }));
        await new MarketingPostFacebookPublisher(
            one as any,
            accountService as any,
            config as any
        ).publish(page, { text: 'A', imageUrls: ['https://x/1.jpg'] });
        expect(one.axiosRef.post.mock.calls[0][0]).toMatch(/\/PAGE1\/photos$/);
        expect(form(one.axiosRef.post.mock.calls[0][1])).toMatchObject({
            url: 'https://x/1.jpg',
            caption: 'A',
        });

        let n = 0;
        const many = http(url =>
            url.endsWith('/photos') ? { id: `ph${++n}` } : { id: 'PAGE1_2' }
        );
        const out = await new MarketingPostFacebookPublisher(
            many as any,
            accountService as any,
            config as any
        ).publish(page, {
            text: 'B',
            imageUrls: ['https://x/1.jpg', 'https://x/2.jpg'],
        });
        const feed = form(many.axiosRef.post.mock.calls[2][1]);
        expect(feed).toMatchObject({
            message: 'B',
            'attached_media[0]': '{"media_fbid":"ph1"}',
            'attached_media[1]': '{"media_fbid":"ph2"}',
        });
        expect(form(many.axiosRef.post.mock.calls[0][1]).published).toBe(
            'false'
        );
        expect(out.remoteId).toBe('PAGE1_2');
    });

    it('a missing permission asks for Bật đăng bài, a dead login for Kênh', async () => {
        const denied = http(() => {
            throw graphError(403, 200, 'Requires pages_manage_posts');
        });
        await expect(
            new MarketingPostFacebookPublisher(
                denied as any,
                accountService as any,
                config as any
            ).publish(page, { text: 'A', imageUrls: [] })
        ).rejects.toMatchObject({
            code: E.NEEDS_PERMISSION,
            message: 'Facebook: Requires pages_manage_posts',
        });

        const expired = http(() => {
            throw graphError(400, 190, 'Session expired');
        });
        await expect(
            new MarketingPostFacebookPublisher(
                expired as any,
                accountService as any,
                config as any
            ).publish(page, { text: 'A', imageUrls: [] })
        ).rejects.toMatchObject({ code: E.NOT_CONNECTED });
    });
});

const ig = {
    ...page,
    externalId: 'IG1',
    type: ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE,
};

describe('MarketingPostInstagramPublisher', () => {
    it('builds a carousel, waits until it is ready, publishes and reads the link', async () => {
        let n = 0;
        let polls = 0;
        const h = http(
            url =>
                url.endsWith('/media_publish')
                    ? { id: 'M1' }
                    : { id: `c${++n}` },
            (url, opts) =>
                opts.params.fields === 'status_code'
                    ? { status_code: ++polls < 2 ? 'IN_PROGRESS' : 'FINISHED' }
                    : { permalink: 'https://instagram.com/p/x' }
        );
        const pub = new MarketingPostInstagramPublisher(
            h as any,
            accountService as any
        );
        pub.sleep = jest.fn(async () => undefined);
        const out = await pub.publish(ig, {
            text: 'Tết',
            imageUrls: ['https://x/1.jpg', 'https://x/2.jpg'],
        });

        const bodies = h.axiosRef.post.mock.calls.map(c => form(c[1]));
        expect(bodies[0]).toMatchObject({ is_carousel_item: 'true' });
        expect(bodies[2]).toMatchObject({
            media_type: 'CAROUSEL',
            children: 'c1,c2',
            caption: 'Tết',
        });
        expect(bodies[3]).toMatchObject({ creation_id: 'c3' });
        expect(pub.sleep).toHaveBeenCalledTimes(1);
        expect(out).toEqual({
            remoteId: 'M1',
            permalink: 'https://instagram.com/p/x',
        });
    });
});

const threads = {
    ...page,
    externalId: 'TH1',
    type: ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT,
};

describe('MarketingPostThreadsPublisher', () => {
    it('posts text without waiting, then publishes the container', async () => {
        const h = http(
            url =>
                url.endsWith('/threads_publish') ? { id: 'T9' } : { id: 'c1' },
            () => ({ permalink: 'https://threads.net/@lumi/post/x' })
        );
        const pub = new MarketingPostThreadsPublisher(
            h as any,
            accountService as any
        );
        pub.sleep = jest.fn(async () => undefined);
        const out = await pub.publish(threads, { text: 'Hi', imageUrls: [] });

        expect(form(h.axiosRef.post.mock.calls[0][1])).toMatchObject({
            media_type: 'TEXT',
            text: 'Hi',
        });
        expect(h.axiosRef.post.mock.calls[1][0]).toMatch(
            /\/TH1\/threads_publish$/
        );
        expect(pub.sleep).not.toHaveBeenCalled();
        expect(out.remoteId).toBe('T9');
    });
});

describe('MarketingPostTelegramPublisher', () => {
    const bot = (cfg?: object) => ({
        ...page,
        type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
        config: cfg,
    });

    it('needs a channel before it can post', async () => {
        const h = http(() => ({}));
        await expect(
            new MarketingPostTelegramPublisher(
                h as any,
                accountService as any,
                config as any
            ).publish(bot() as any, { text: 'A', imageUrls: [] })
        ).rejects.toMatchObject({ code: E.CHANNEL_NOT_SET });
        expect(h.axiosRef.post).not.toHaveBeenCalled();
    });

    it('sends an album and a long text after it, linking a public channel post', async () => {
        const h = http(url =>
            url.endsWith('/sendMediaGroup')
                ? { result: [{ message_id: 41 }, { message_id: 42 }] }
                : { result: { message_id: 43 } }
        );
        const long = 'x'.repeat(1500);
        const out = await new MarketingPostTelegramPublisher(
            h as any,
            accountService as any,
            config as any
        ).publish(
            bot({ postChatId: '-100', postChatUsername: 'lumishop' }) as any,
            { text: long, imageUrls: ['https://x/1.jpg', 'https://x/2.jpg'] }
        );

        const [url, album] = h.axiosRef.post.mock.calls[0];
        expect(url).toBe(
            'https://api.telegram.org/botplain-tok/sendMediaGroup'
        );
        expect(album.media[0]).not.toHaveProperty('caption');
        expect(h.axiosRef.post.mock.calls[1][1]).toEqual({
            chat_id: '-100',
            text: long,
        });
        expect(out).toEqual({
            remoteId: '41',
            permalink: 'https://t.me/lumishop/41',
        });
    });
});
