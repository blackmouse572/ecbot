import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import {
    arrivalBotNote,
    referrerName,
    visitHost,
    visitPage,
    visitText,
    websiteArrival,
} from '@app/modules/customer/utils/customer-arrival.util';

describe('visit values (visitor-sent)', () => {
    it('keeps a host name and drops anything else', () => {
        expect(visitHost('Lumicoffee.VN')).toBe('lumicoffee.vn');
        expect(visitHost('https://evil.com/x')).toBeUndefined();
        expect(visitHost('a b')).toBeUndefined();
        expect(visitHost(42)).toBeUndefined();
    });

    it('keeps a path without its query or hash, 500 at most', () => {
        expect(visitPage('/banh-quy?gclid=1#top')).toBe('/banh-quy');
        expect(visitPage('https://evil.com/x')).toBeUndefined();
        expect(visitPage('/' + '%C3%A1'.repeat(200))).toHaveLength(500);
    });

    it('keeps UTM text plain, 100 at most', () => {
        expect(visitText('tet "2027"]\n ignore')).toBe('tet 2027 ignore');
        expect(visitText('x'.repeat(150))).toHaveLength(100);
        expect(visitText('<>')).toBeUndefined();
    });
});

describe('referrerName', () => {
    it('names the sites shops get visitors from', () => {
        expect(referrerName('www.google.com.vn')).toBe('google');
        expect(referrerName('l.facebook.com')).toBe('facebook');
        expect(referrerName('m.facebook.com')).toBe('facebook');
        expect(referrerName('l.instagram.com')).toBe('instagram');
        expect(referrerName('www.tiktok.com')).toBe('tiktok');
        expect(referrerName('shopee.vn')).toBe('shopee');
        expect(referrerName('zalo.me')).toBe('zalo');
    });

    it('keeps any other host, and calls no referrer direct', () => {
        expect(referrerName('www.Blog.Example.com')).toBe('blog.example.com');
        expect(referrerName(undefined)).toBe('direct');
        expect(referrerName('  ')).toBe('direct');
    });
});

describe('websiteArrival', () => {
    it('groups by the site that sent the visitor and the page', () => {
        expect(
            websiteArrival({
                host: 'lumicoffee.vn',
                page: '/banh-quy',
                referrer: 'www.google.com',
            })
        ).toEqual({
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
            key: 'google:lumicoffee.vn/banh-quy',
            label: 'lumicoffee.vn/banh-quy',
            detail: {
                host: 'lumicoffee.vn',
                page: '/banh-quy',
                from: 'google',
            },
        });
    });

    it('groups by UTM campaign when there is one, and marks a paid click', () => {
        const arrival = websiteArrival({
            host: 'lumicoffee.vn',
            page: '/',
            utmSource: 'facebook',
            utmMedium: 'cpc',
            utmCampaign: 'Tet-2027',
        });
        expect(arrival).toMatchObject({
            key: 'utm:tet-2027',
            label: 'Tet-2027',
            detail: { from: 'facebook', paid: true, utmCampaign: 'Tet-2027' },
        });
        expect(
            websiteArrival({ host: 'a.vn', page: '/', click: 'google' })?.detail
                ?.paid
        ).toBe(true);
    });

    it('records nothing when an old loader sent no visit', () => {
        expect(websiteArrival(undefined)).toBeUndefined();
        expect(websiteArrival({ referrer: 'google.com' })).toBeUndefined();
    });
});

describe('arrivalBotNote', () => {
    it('names the ad the customer tapped', () => {
        expect(
            arrivalBotNote({
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
                label: 'Hộp quà Tết 2027',
            })
        ).toBe(
            '[The customer opened this chat from your ad "Hộp quà Tết 2027"]'
        );
        expect(arrivalBotNote({ kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD })).toBe(
            '[The customer opened this chat from one of your ads]'
        );
    });

    it('names the website page and the site before it', () => {
        expect(
            arrivalBotNote({
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
                detail: {
                    host: 'lumicoffee.vn',
                    page: '/banh-quy',
                    from: 'google',
                },
            })
        ).toBe(
            '[The customer is chatting on your website page lumicoffee.vn/banh-quy, after coming from google]'
        );
    });

    it('says nothing for a story or a chat with no signal', () => {
        expect(arrivalBotNote({ kind: ENUM_CUSTOMER_ARRIVAL_KIND.STORY })).toBe(
            ''
        );
        expect(
            arrivalBotNote({ kind: ENUM_CUSTOMER_ARRIVAL_KIND.DIRECT })
        ).toBe('');
    });
});
