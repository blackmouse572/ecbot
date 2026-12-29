import { AxiosError, AxiosHeaders } from 'axios';
import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import { ENUM_MARKETING_POST_ERROR as E } from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostFacebookPublisher } from 'src/modules/marketing/publishers/marketing-post-facebook.publisher';
import { MarketingPostInstagramPublisher } from 'src/modules/marketing/publishers/marketing-post-instagram.publisher';
import { MarketingPostTelegramPublisher } from 'src/modules/marketing/publishers/marketing-post-telegram.publisher';
import {
    MEDIA_READY_INTERVAL_MS,
    MEDIA_READY_POLLS,
    waitForMediaReady,
} from 'src/modules/marketing/publishers/marketing-post-meta-media.util';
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

/** The publishers wait between status polls; tests skip the wait. */
const noSleep = (pub: object) =>
    jest.spyOn(pub as any, 'sleep').mockResolvedValue(undefined);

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
        const sleep = noSleep(pub);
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
        expect(sleep).toHaveBeenCalledTimes(1);
        expect(sleep).toHaveBeenCalledWith(MEDIA_READY_INTERVAL_MS);
        expect(out).toEqual({
            remoteId: 'M1',
            permalink: 'https://instagram.com/p/x',
        });
    });
});

describe('MarketingPostInstagramPublisher, one picture', () => {
    it('sends the caption on the picture container itself', async () => {
        const h = http(
            url =>
                url.endsWith('/media_publish') ? { id: 'M2' } : { id: 'c1' },
            (url, opts) =>
                opts.params.fields === 'status_code'
                    ? { status_code: 'FINISHED' }
                    : { permalink: 'https://instagram.com/p/y' }
        );
        const pub = new MarketingPostInstagramPublisher(
            h as any,
            accountService as any
        );
        noSleep(pub);
        await pub.publish(ig, { text: 'Sale', imageUrls: ['https://x/1.jpg'] });

        const [url, body] = h.axiosRef.post.mock.calls[0];
        expect(url).toMatch(/\/IG1\/media$/);
        expect(form(body)).toEqual({
            image_url: 'https://x/1.jpg',
            caption: 'Sale',
            access_token: 'plain-tok',
        });
        expect(form(h.axiosRef.post.mock.calls[1][1])).toMatchObject({
            creation_id: 'c1',
        });
    });
});

describe('MarketingPostInstagramPublisher, error on publish', () => {
    it('counts the post as sent when the container already shows PUBLISHED', async () => {
        const h = {
            axiosRef: {
                post: jest.fn(async (url: string) => {
                    if (url.endsWith('/media_publish')) {
                        throw graphError(
                            500,
                            2,
                            'Service temporarily unavailable'
                        );
                    }
                    return { data: { id: 'c1' } };
                }),
                get: jest.fn(),
            },
        };
        h.axiosRef.get
            .mockResolvedValueOnce({ data: { status_code: 'FINISHED' } })
            .mockResolvedValue({ data: { status_code: 'PUBLISHED' } });
        const pub = new MarketingPostInstagramPublisher(
            h as any,
            accountService as any
        );
        noSleep(pub);
        await expect(
            pub.publish(ig, { text: 'Sale', imageUrls: ['https://x/1.jpg'] })
        ).resolves.toEqual({ remoteId: 'c1', permalink: undefined });
    });
});

const threads = {
    ...page,
    externalId: 'TH1',
    type: ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT,
};

describe('MarketingPostThreadsPublisher', () => {
    it('posts text once Threads says the container is ready', async () => {
        let polls = 0;
        const h = http(
            url =>
                url.endsWith('/threads_publish') ? { id: 'T9' } : { id: 'c1' },
            (url, opts) =>
                opts.params.fields === 'status'
                    ? { status: ++polls < 2 ? 'IN_PROGRESS' : 'FINISHED' }
                    : { permalink: 'https://threads.net/@lumi/post/x' }
        );
        const pub = new MarketingPostThreadsPublisher(
            h as any,
            accountService as any
        );
        const sleep = noSleep(pub);
        const out = await pub.publish(threads, { text: 'Hi', imageUrls: [] });

        expect(form(h.axiosRef.post.mock.calls[0][1])).toMatchObject({
            media_type: 'TEXT',
            text: 'Hi',
        });
        expect(h.axiosRef.post.mock.calls[1][0]).toMatch(
            /\/TH1\/threads_publish$/
        );
        expect(sleep).toHaveBeenCalledTimes(1);
        expect(out).toEqual({
            remoteId: 'T9',
            permalink: 'https://threads.net/@lumi/post/x',
        });
    });

    function failingPublish(afterError: string) {
        const h = {
            axiosRef: {
                post: jest.fn(async (url: string) => {
                    if (url.endsWith('/threads_publish')) {
                        throw graphError(400, 24, 'Media Not Found');
                    }
                    return { data: { id: 'c1' } };
                }),
                get: jest.fn(async () => ({ data: { status: 'FINISHED' } })),
            },
        };
        // Ready before publishing; after the error, what Threads says now.
        h.axiosRef.get
            .mockResolvedValueOnce({ data: { status: 'FINISHED' } })
            .mockResolvedValue({ data: { status: afterError } });
        const pub = new MarketingPostThreadsPublisher(
            h as any,
            accountService as any
        );
        noSleep(pub);
        return pub;
    }

    it('counts the post as sent when Threads errors but the post went live', async () => {
        const pub = failingPublish('PUBLISHED');
        await expect(
            pub.publish(threads, { text: 'Hi', imageUrls: [] })
        ).resolves.toEqual({ remoteId: 'c1', permalink: undefined });
    });

    it('still fails when the post did not go live', async () => {
        const pub = failingPublish('FINISHED');
        await expect(
            pub.publish(threads, { text: 'Hi', imageUrls: [] })
        ).rejects.toThrow('Threads: Media Not Found');
    });
});

describe('MarketingPostThreadsPublisher, pictures', () => {
    function threadsHttp() {
        let n = 0;
        let polls = 0;
        return http(
            url =>
                url.endsWith('/threads_publish')
                    ? { id: 'T1' }
                    : { id: `c${++n}` },
            (url, opts) =>
                opts.params.fields === 'status'
                    ? { status: ++polls < 2 ? 'IN_PROGRESS' : 'FINISHED' }
                    : { permalink: 'https://threads.net/@lumi/post/y' }
        );
    }

    it('one picture is an IMAGE container with the text, published once ready', async () => {
        const h = threadsHttp();
        const pub = new MarketingPostThreadsPublisher(
            h as any,
            accountService as any
        );
        const sleep = noSleep(pub);
        await pub.publish(threads, {
            text: 'Hi',
            imageUrls: ['https://x/1.jpg'],
        });

        const bodies = h.axiosRef.post.mock.calls.map(c => form(c[1]));
        expect(bodies[0]).toMatchObject({
            media_type: 'IMAGE',
            image_url: 'https://x/1.jpg',
            text: 'Hi',
        });
        expect(bodies[1]).toMatchObject({ creation_id: 'c1' });
        expect(sleep).toHaveBeenCalledTimes(1);
    });

    it('several pictures are a CAROUSEL of IMAGE items, text on the carousel', async () => {
        const h = threadsHttp();
        const pub = new MarketingPostThreadsPublisher(
            h as any,
            accountService as any
        );
        noSleep(pub);
        await pub.publish(threads, {
            text: 'Hi',
            imageUrls: ['https://x/1.jpg', 'https://x/2.jpg'],
        });

        const bodies = h.axiosRef.post.mock.calls.map(c => form(c[1]));
        expect(bodies[0]).toMatchObject({
            media_type: 'IMAGE',
            is_carousel_item: 'true',
        });
        expect(bodies[0]).not.toHaveProperty('text');
        expect(bodies[2]).toMatchObject({
            media_type: 'CAROUSEL',
            children: 'c1,c2',
            text: 'Hi',
        });
        expect(bodies[3]).toMatchObject({ creation_id: 'c3' });
    });
});

describe('waitForMediaReady', () => {
    const sleep = () => jest.fn(async () => undefined);

    it('returns once the container is FINISHED', async () => {
        const s = sleep();
        const status = jest
            .fn()
            .mockResolvedValueOnce('IN_PROGRESS')
            .mockResolvedValueOnce('FINISHED');
        await waitForMediaReady(status, s);
        expect(s).toHaveBeenCalledTimes(1);
    });

    it('keeps polling while the status cannot be read', async () => {
        const s = sleep();
        const status = jest
            .fn()
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce('FINISHED');
        await waitForMediaReady(status, s);
        expect(status).toHaveBeenCalledTimes(2);
    });

    it.each(['ERROR', 'EXPIRED'])('stops on %s', async state => {
        await expect(
            waitForMediaReady(async () => state, sleep())
        ).rejects.toThrow(`could not be processed (${state})`);
    });

    it('gives up after the last poll', async () => {
        const s = sleep();
        await expect(
            waitForMediaReady(async () => undefined, s)
        ).rejects.toThrow('took too long');
        expect(s).toHaveBeenCalledTimes(MEDIA_READY_POLLS);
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

    it('one picture goes with its caption, an album carries it on the first item', async () => {
        const one = http(() => ({ result: { message_id: 7 } }));
        const out = await new MarketingPostTelegramPublisher(
            one as any,
            accountService as any,
            config as any
        ).publish(bot({ postChatId: '-100' }) as any, {
            text: 'Sale',
            imageUrls: ['https://x/1.jpg'],
        });
        expect(one.axiosRef.post).toHaveBeenCalledTimes(1);
        expect(one.axiosRef.post.mock.calls[0][0]).toMatch(/\/sendPhoto$/);
        expect(one.axiosRef.post.mock.calls[0][1]).toEqual({
            chat_id: '-100',
            photo: 'https://x/1.jpg',
            caption: 'Sale',
        });
        expect(out).toEqual({ remoteId: '7', permalink: null });

        const album = http(() => ({
            result: [{ message_id: 8 }, { message_id: 9 }],
        }));
        await new MarketingPostTelegramPublisher(
            album as any,
            accountService as any,
            config as any
        ).publish(bot({ postChatId: '-100' }) as any, {
            text: 'Sale',
            imageUrls: ['https://x/1.jpg', 'https://x/2.jpg'],
        });
        expect(album.axiosRef.post).toHaveBeenCalledTimes(1);
        const { media } = album.axiosRef.post.mock.calls[0][1];
        expect(media[0]).toEqual({
            type: 'photo',
            media: 'https://x/1.jpg',
            caption: 'Sale',
        });
        expect(media[1]).not.toHaveProperty('caption');
    });
});
