import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import {
    arrivalBotNote,
    referrerName,
    websiteArrival,
} from '@app/modules/customer/utils/customer-arrival.util';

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
