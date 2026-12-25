import { ENUM_MARKETING_POST_PROCESS } from 'src/modules/marketing/enums/marketing-post.enum';
import {
    ENUM_MARKETING_PROFILE_DRAFT_STATUS as STATUS,
    ENUM_MARKETING_PROFILE_SOURCE as SRC,
} from 'src/modules/marketing/enums/marketing-profile.enum';
import { MarketingProfileDraftService } from 'src/modules/marketing/services/marketing-profile-draft.service';

const NOW = new Date('2026-12-25T07:00:00.000Z');
const WORKSPACE = { id: 'ws', name: 'Gốm Lumi', slug: 'gom-lumi' } as any;

const ANSWER = JSON.stringify({
    messages: ['Gốm làm tay', 'Giao trong ngày'],
    pillars: [
        { name: 'Sản phẩm', target: 60 },
        { name: 'Mẹo dùng', target: 40 },
    ],
    competitors: [
        { url: 'https://may.vn', name: 'Shop Mây', promise: 'Rẻ nhất' },
    ],
});

function setup(saved: any = null, allowed = true) {
    const profileRepository = {
        findOne: jest.fn(async () => saved),
        save: jest.fn(async (s: unknown) => s),
        create: jest.fn(async (s: unknown) => s),
        claimDraft: jest.fn(async () => true),
        releaseDraft: jest.fn(async () => undefined),
        reload: jest.fn(async (s: unknown) => s),
        getEntityManager: () => ({
            getReference: (_: unknown, id: string) => ({ id }),
        }),
    };
    const postRepository = {
        suggestKnowledge: jest.fn(async () => [
            { title: 'Bảng giá', content: 'Cốc 120k' },
        ]),
        suggestQuestions: jest.fn(async () => ['Có giao Hà Nội không?']),
        suggestOffers: jest.fn(async () => []),
        recentPublishedTexts: jest.fn(async () => ['Bộ cốc mới về']),
    };
    const profileService = {
        get: jest.fn(async () => ({ draft: saved?.draft })),
        read: jest.fn(async () => ({ voice: null })),
    };
    const ai = {
        write: jest.fn(async () => ({
            text: ANSWER,
            usage: { input: 1, output: 1 },
            model: 'm',
        })),
    };
    const tasks = { enqueue: jest.fn() };
    const egress = {
        fetch: jest.fn(async (url: string) => ({
            ok: true,
            text: async () => `<h1>${url}</h1><p>Trang của shop</p>`,
        })),
    };
    const notifications = { create: jest.fn(async () => ({})) };
    const messages = { setMessage: (key: string) => key };
    const meter = {
        check: jest.fn(async () => ({ allowed, reason: 'quota' })),
        record: jest.fn(async () => undefined),
    };
    const service = new MarketingProfileDraftService(
        profileRepository as any,
        postRepository as any,
        profileService as any,
        ai as any,
        tasks as any,
        egress as any,
        notifications as any,
        messages as any,
        meter as any
    );
    return {
        service,
        profileRepository,
        ai,
        tasks,
        egress,
        notifications,
        meter,
    };
}

const running = (over = {}) => ({
    status: STATUS.RUNNING,
    startedAt: NOW,
    finishedAt: null,
    by: 'u1',
    shopName: 'Gốm Lumi',
    slug: 'gom-lumi',
    website: 'https://lumi.vn',
    competitors: ['https://may.vn'],
    filled: null,
    ...over,
});

const profile = (over = {}) => ({
    messages: [],
    pillars: [],
    voice: null,
    facts: null,
    competitors: [],
    shopDates: [],
    draft: running(),
    ...over,
});

describe('MarketingProfileDraftService', () => {
    describe('start', () => {
        it('marks the run on the profile and queues it on the post queue', async () => {
            const { service, profileRepository, tasks } = setup();

            await service.start(
                WORKSPACE,
                'u1',
                {
                    website: 'https://lumi.vn',
                    competitors: ['https://may.vn', 'https://may.vn'],
                },
                NOW
            );

            expect(profileRepository.claimDraft).toHaveBeenCalledWith(
                expect.anything(),
                expect.objectContaining({
                    status: STATUS.RUNNING,
                    by: 'u1',
                    slug: 'gom-lumi',
                    competitors: ['https://may.vn'],
                }),
                new Date(NOW.getTime() - 15 * 60 * 1000)
            );
            expect(tasks.enqueue).toHaveBeenCalledWith(
                'marketing-post',
                ENUM_MARKETING_POST_PROCESS.PROFILE_DRAFT,
                { workspaceId: 'ws' },
                expect.anything()
            );
        });

        it('refuses a second run while one is going', async () => {
            const { service, tasks, profileRepository } = setup(profile());
            profileRepository.claimDraft.mockResolvedValueOnce(false);

            await expect(
                service.start(WORKSPACE, 'u1', {}, NOW)
            ).rejects.toMatchObject({
                response: { message: 'marketingProfile.error.draftRunning' },
            });
            expect(tasks.enqueue).not.toHaveBeenCalled();
        });

        it('stops when the token quota is used up', async () => {
            const { service, tasks } = setup(null, false);

            await expect(
                service.start(WORKSPACE, 'u1', {}, NOW)
            ).rejects.toMatchObject({
                response: { message: 'tokenUsage.error.quotaExhausted' },
            });
            expect(tasks.enqueue).not.toHaveBeenCalled();
        });

        it('puts the last result back when the run cannot be queued', async () => {
            const last = running({
                status: STATUS.DONE,
                startedAt: new Date(NOW.getTime() - 60 * 60 * 1000),
            });
            const saved = profile({ draft: last });
            const { service, profileRepository, tasks } = setup(saved);
            tasks.enqueue.mockRejectedValueOnce(new Error('queue down'));

            await expect(
                service.start(WORKSPACE, 'u1', {}, NOW)
            ).rejects.toThrow('queue down');
            expect(profileRepository.releaseDraft).toHaveBeenCalledWith(
                expect.anything(),
                NOW,
                last
            );
        });
    });

    describe('run', () => {
        it('fills the empty parts as AI đoán, meters the call and tells the member', async () => {
            const saved = profile();
            const { service, ai, egress, notifications, meter } = setup(saved);

            await service.run('ws', NOW);

            expect(egress.fetch).toHaveBeenCalledTimes(2);
            const [, state] = ai.write.mock.calls[0] as unknown as [
                string,
                string,
            ];
            expect(state).toContain('Trang của shop');
            expect(state).toContain('Bảng giá: Cốc 120k');
            expect(meter.record).toHaveBeenCalled();
            expect(saved.messages).toEqual([
                { text: 'Gốm làm tay', source: SRC.AI },
                { text: 'Giao trong ngày', source: SRC.AI },
            ]);
            expect(saved.pillars).toHaveLength(2);
            // Voice words wait for AI proposals (phase 2): nothing unmarked.
            expect(saved.voice).toBeNull();
            expect(saved.competitors).toEqual([
                expect.objectContaining({
                    name: 'Shop Mây',
                    url: 'https://may.vn',
                    source: SRC.AI,
                    readAt: NOW,
                }),
            ]);
            expect(saved.facts).toMatchObject({ link: 'https://lumi.vn' });
            expect(saved.draft).toMatchObject({
                status: STATUS.DONE,
                filled: { messages: 2, pillars: 2, competitors: 1 },
            });
            expect(notifications.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    recipient: 'u1',
                    metadata: expect.objectContaining({
                        actionUrl: '/gom-lumi/marketing/posts?part=messages',
                    }),
                })
            );
        });

        it('never touches what the shop wrote', async () => {
            const mine = [{ text: 'Của shop', source: SRC.USER }];
            const saved = profile({ messages: mine });
            const { service } = setup(saved);

            await service.run('ws', NOW);

            expect(saved.messages).toEqual(mine);
            expect(saved.draft).toMatchObject({
                filled: expect.objectContaining({ messages: 0 }),
            });
        });

        it('keeps what the shop saved while the run was going', async () => {
            const saved = profile();
            const { service, profileRepository } = setup(saved);
            const mine = [{ text: 'Shop vừa viết', source: SRC.USER }];
            profileRepository.reload.mockImplementationOnce(async (s: any) => {
                s.messages = mine;
                return s;
            });

            await service.run('ws', NOW);

            expect(saved.messages).toEqual(mine);
            expect(saved.draft).toMatchObject({ status: STATUS.DONE });
        });

        it('drops its result when a newer run has taken over', async () => {
            const saved = profile();
            const { service, profileRepository, notifications } = setup(saved);
            const newer = running({ startedAt: new Date(NOW.getTime() + 1) });
            profileRepository.reload.mockImplementationOnce(async (s: any) => {
                s.draft = newer;
                return s;
            });

            await service.run('ws', NOW);

            expect(saved.draft).toBe(newer);
            expect(saved.messages).toEqual([]);
            expect(profileRepository.save).not.toHaveBeenCalled();
            expect(notifications.create).not.toHaveBeenCalled();
        });

        it('marks the run failed when the AI gives no profile', async () => {
            const saved = profile();
            const { service, ai, notifications } = setup(saved);
            ai.write.mockResolvedValueOnce({
                text: 'xin lỗi',
                usage: null,
                model: 'm',
            } as any);

            await service.run('ws', NOW);

            expect(saved.draft).toMatchObject({ status: STATUS.FAILED });
            expect(saved.messages).toEqual([]);
            expect(notifications.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    title: 'marketingProfile.notification.draftFailed.title',
                })
            );
        });

        it('does nothing when no run is waiting', async () => {
            const { service, ai } = setup(
                profile({ draft: running({ status: STATUS.DONE }) })
            );

            await service.run('ws', NOW);

            expect(ai.write).not.toHaveBeenCalled();
        });
    });
});
