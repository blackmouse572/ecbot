import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import { PlatformWebhookEvent } from '@app/modules/platform/interfaces/platform-adapter.interface';
import { arrivalSignal } from '@app/modules/platform/utils/arrival-signal.util';

const event = (extra: Partial<PlatformWebhookEvent>): PlatformWebhookEvent => ({
    kind: 'message',
    accountKey: 'PAGE',
    senderId: 'S',
    recipientId: 'PAGE',
    text: 'giá sao shop',
    timestamp: new Date(),
    raw: {},
    ...extra,
});

describe('arrivalSignal', () => {
    it("reads a click through from one of the shop's posts", () => {
        expect(
            arrivalSignal(
                event({
                    referral: {
                        source: 'post',
                        post: {
                            id: '99',
                            title: 'Bánh quy bơ',
                            url: 'https://fb.com/p/99',
                        },
                    },
                })
            )
        ).toEqual({
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.POST,
            key: '99',
            label: 'Bánh quy bơ',
            detail: { postId: '99', url: 'https://fb.com/p/99' },
        });
    });

    it('reads a click-to-chat ad with what it showed', () => {
        expect(
            arrivalSignal(
                event({
                    referral: {
                        source: 'ad',
                        adId: '6045',
                        ad: {
                            title: 'Hộp quà Tết 2027',
                            photoUrl: 'https://cdn/ad.jpg',
                            postId: '111_222',
                        },
                    },
                })
            )
        ).toEqual({
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.AD,
            key: '6045',
            label: 'Hộp quà Tết 2027',
            detail: {
                adId: '6045',
                photoUrl: 'https://cdn/ad.jpg',
                postId: '111_222',
            },
        });
    });

    it('groups an ad with no id by its post', () => {
        expect(
            arrivalSignal(
                event({ referral: { source: 'ad', ad: { postId: 'P1' } } })
            )?.key
        ).toBe('P1');
    });

    it('keeps any link code as typed, ours or not', () => {
        expect(
            arrivalSignal(
                event({ referral: { source: 'link', ref: 'KOL_Linh' } })
            )
        ).toEqual({
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.LINK,
            key: 'kol_linh',
            label: 'KOL_Linh',
        });
        expect(
            arrivalSignal(
                event({ referral: { source: 'link', code: 'to-roi-tet' } })
            )?.label
        ).toBe('to-roi-tet');
    });

    it('reads a reply under a post by its first post', () => {
        expect(
            arrivalSignal(
                event({
                    replyTo: {
                        kind: 'post',
                        externalMessageId: 'comment-2',
                        rootExternalId: 'post-1',
                    },
                })
            )
        ).toEqual({
            kind: ENUM_CUSTOMER_ARRIVAL_KIND.POST,
            key: 'post-1',
            detail: { postId: 'post-1' },
        });
    });

    it('tells a story reply from a story mention', () => {
        expect(arrivalSignal(event({ replyTo: { kind: 'story' } }))?.key).toBe(
            'reply'
        );
        expect(
            arrivalSignal(event({ attachments: [{ type: 'story' }] }))?.key
        ).toBe('mention');
    });

    it('says nothing for an ordinary message', () => {
        expect(arrivalSignal(event({}))).toBeUndefined();
    });
});
