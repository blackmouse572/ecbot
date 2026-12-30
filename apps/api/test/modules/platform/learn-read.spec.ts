import { InstagramPlatformAdapter } from '../../../src/modules/platform/adapters/instagram/instagram.platform-adapter';
import { MessengerPlatformAdapter } from '../../../src/modules/platform/adapters/messenger/messenger.platform-adapter';
import { metaHoursText } from '../../../src/modules/platform/utils/learn-read.util';

const config = { get: () => 'test-value' };
const tokens = { decryptToken: () => 'TOKEN' };
const since = new Date('2026-12-01T00:00:00Z');

describe('MessengerPlatformAdapter.readForLearning', () => {
    const page = { id: 'acc-1', externalId: 'page-1' } as any;
    const make = (get: jest.Mock) =>
        new MessengerPlatformAdapter(
            config as any,
            { axiosRef: { get } } as any,
            tokens as any
        );

    it("reads the Page's details and its chats, shop lines marked", async () => {
        const get = jest
            .fn()
            .mockResolvedValueOnce({
                data: {
                    name: 'Mộc Skincare',
                    about: 'Mỹ phẩm thiên nhiên',
                    phone: '0901 234 567',
                    hours: { mon_1_open: '08:00', mon_1_close: '21:00' },
                },
            })
            .mockResolvedValueOnce({ data: { data: [{ id: 'c1' }] } })
            .mockResolvedValueOnce({
                data: {
                    messages: {
                        data: [
                            {
                                id: 'm2',
                                created_time: '2026-12-10T10:01:00Z',
                                from: { id: 'page-1' },
                                to: { data: [{ id: 'psid-1' }] },
                                message: 'Dạ ship 30.000đ chị nhé',
                            },
                            {
                                id: 'm1',
                                created_time: '2026-12-10T10:00:00Z',
                                from: { id: 'psid-1' },
                                message: 'Ship bao nhiêu shop?',
                            },
                        ],
                    },
                },
            });

        const read = await make(get).readForLearning(page, {
            since,
            maxChats: 20,
        });

        expect(read.profile).toEqual([
            'Tên Trang: Mộc Skincare',
            'Giới thiệu: Mỹ phẩm thiên nhiên',
            'Số điện thoại: 0901 234 567',
            'Giờ mở cửa: T2 08:00-21:00',
        ]);
        expect(read.chats).toHaveLength(1);
        expect(read.chats[0].map(l => [l.id, l.fromShop])).toEqual([
            ['m1', false],
            ['m2', true],
        ]);
        // Only as many conversation pages as the chat cap needs.
        expect(get.mock.calls[1][1].params.limit).toBe('25');
    });

    it('still reads chats when the Page details are refused', async () => {
        const get = jest
            .fn()
            .mockRejectedValueOnce(new Error('(#100) missing permission'))
            .mockResolvedValueOnce({ data: { data: [] } });

        const read = await make(get).readForLearning(page, {
            since,
            maxChats: 20,
        });

        expect(read).toEqual({ profile: [], chats: [] });
    });
});

describe('InstagramPlatformAdapter.readForLearning', () => {
    const account = { id: 'acc-2', externalId: 'ig-1' } as any;

    it('reads the bio and the text lines of each chat, oldest first, since the window', async () => {
        const get = jest
            .fn()
            .mockResolvedValueOnce({
                data: { username: 'mocskincare', biography: 'Skincare 🌿' },
            })
            .mockResolvedValueOnce({
                data: {
                    data: [
                        {
                            messages: {
                                data: [
                                    {
                                        id: 'i3',
                                        message: 'Dạ còn hàng ạ',
                                        created_time: '2026-12-11T09:01:00Z',
                                        from: { id: 'ig-1' },
                                    },
                                    {
                                        id: 'i2',
                                        message: 'Còn Lumi Clear không?',
                                        created_time: '2026-12-11T09:00:00Z',
                                        from: { id: 'igsid-9' },
                                    },
                                    {
                                        id: 'i1',
                                        message: 'cũ quá',
                                        created_time: '2026-10-01T09:00:00Z',
                                        from: { id: 'igsid-9' },
                                    },
                                ],
                            },
                        },
                        { messages: { data: [] } },
                    ],
                },
            });
        const adapter = new InstagramPlatformAdapter(
            config as any,
            { axiosRef: { get } } as any,
            tokens as any
        );

        const read = await adapter.readForLearning(account, {
            since,
            maxChats: 20,
        });

        expect(read.profile).toEqual([
            'Tên: mocskincare',
            'Giới thiệu: Skincare 🌿',
        ]);
        expect(read.chats).toEqual([
            [
                expect.objectContaining({ id: 'i2', fromShop: false }),
                expect.objectContaining({ id: 'i3', fromShop: true }),
            ],
        ]);
        expect(get.mock.calls[1][1].params.platform).toBe('instagram');
    });

    const chatPage = (id: string, after?: string) => ({
        data: {
            data: [
                {
                    messages: {
                        data: [
                            {
                                id,
                                message: 'Dạ shop mở cửa 8h ạ',
                                created_time: '2026-12-11T09:01:00Z',
                                from: { id: 'ig-1' },
                            },
                        ],
                    },
                },
            ],
            paging: after
                ? { cursors: { after }, next: 'https://next' }
                : undefined,
        },
    });

    it('still reads chats when the bio is refused', async () => {
        const get = jest
            .fn()
            .mockRejectedValueOnce(new Error('(#10) permission'))
            .mockResolvedValueOnce(chatPage('i1'));
        const adapter = new InstagramPlatformAdapter(
            config as any,
            { axiosRef: { get } } as any,
            tokens as any
        );

        const read = await adapter.readForLearning(account, {
            since,
            maxChats: 20,
        });

        expect(read.profile).toEqual([]);
        expect(read.chats).toHaveLength(1);
    });

    it('keeps the chats already read when a later page fails', async () => {
        const get = jest
            .fn()
            .mockResolvedValueOnce({ data: { username: 'moc' } })
            .mockResolvedValueOnce(chatPage('i1', 'c1'))
            .mockRejectedValueOnce(new Error('rate limited'));
        const adapter = new InstagramPlatformAdapter(
            config as any,
            { axiosRef: { get } } as any,
            tokens as any
        );

        const read = await adapter.readForLearning(account, {
            since,
            maxChats: 20,
        });

        expect(read.chats).toEqual([[expect.objectContaining({ id: 'i1' })]]);
    });

    it('fails when nothing at all could be read', async () => {
        const get = jest.fn().mockRejectedValue(new Error('token expired'));
        const adapter = new InstagramPlatformAdapter(
            config as any,
            { axiosRef: { get } } as any,
            tokens as any
        );

        await expect(
            adapter.readForLearning(account, { since, maxChats: 20 })
        ).rejects.toThrow('token expired');
    });
});

describe('metaHoursText', () => {
    it('lists each day with its spans', () => {
        expect(
            metaHoursText({
                mon_1_open: '08:00',
                mon_1_close: '12:00',
                mon_2_open: '13:00',
                mon_2_close: '21:00',
                sun_1_open: '09:00',
                sun_1_close: '17:00',
            })
        ).toBe('T2 08:00-12:00, 13:00-21:00; CN 09:00-17:00');
    });
});
