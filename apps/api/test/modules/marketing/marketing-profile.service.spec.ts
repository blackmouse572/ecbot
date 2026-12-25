import { ENUM_MARKETING_PROFILE_SOURCE as SRC } from 'src/modules/marketing/enums/marketing-profile.enum';
import { MarketingProfileService } from 'src/modules/marketing/services/marketing-profile.service';

const AGENT = {
    name: 'Lumi',
    agentProfile: {
        personality: ['warm', 'playful'],
        formality: 'casual',
        addressStyle: 'em_anhchi',
        emoji: true,
    },
};

function makeService(saved: Record<string, unknown> | null = null) {
    const profileRepository = {
        findOne: jest.fn(async () => saved),
        save: jest.fn(async (e: unknown) => e),
        create: jest.fn(async (e: unknown) => e),
        getEntityManager: () => ({
            getReference: (_: unknown, id: string) => ({ id }),
        }),
    };
    const postRepository = {
        countByPillar: jest.fn(async () => ({ 'Món mới': 3 })),
        countByDay: jest.fn(async () => ({
            '2027-01-01': { posts: 2, suggested: 1 },
        })),
    };
    const chatbotRepository = { find: jest.fn(async () => [AGENT]) };
    const configService = { get: () => 'Asia/Ho_Chi_Minh' };
    return {
        service: new MarketingProfileService(
            profileRepository as any,
            postRepository as any,
            chatbotRepository as any,
            configService as any
        ),
        profileRepository,
        chatbotRepository,
        postRepository,
    };
}

describe('MarketingProfileService', () => {
    it('fills Cách nói from the agent until the shop saves a voice', async () => {
        const { service } = makeService();
        const profile = await service.get('ws1');
        expect(profile.voiceFromAgent).toBe('Lumi');
        expect(profile.voice).toMatchObject({
            personality: ['warm', 'playful'],
            formality: 'casual',
            addressSelf: 'em',
            addressCustomer: 'anh chị',
            emoji: true,
            avoid: [],
        });
        expect(profile.messages).toEqual([]);
    });

    it('counts the last 30 days of posts per pillar', async () => {
        const { service, chatbotRepository } = makeService({
            messages: [],
            pillars: [
                { name: 'Món mới', target: 40, source: SRC.USER },
                { name: 'Hậu trường', target: 20, source: SRC.USER },
            ],
            voice: {
                personality: [],
                emoji: false,
                use: [],
                avoid: [],
                samples: [],
            },
            competitors: [],
            shopDates: [],
        });
        const profile = await service.get('ws1');
        expect(profile.pillars.map(p => [p.name, p.posts])).toEqual([
            ['Món mới', 3],
            ['Hậu trường', 0],
        ]);
        expect(profile.voiceFromAgent).toBeNull();
        expect(chatbotRepository.find).not.toHaveBeenCalled();
    });

    it('saves only the parts sent', async () => {
        const saved = {
            messages: [{ text: 'Cũ', source: SRC.USER }],
            pillars: [{ name: 'Món mới', target: 40, source: SRC.USER }],
            competitors: [],
            shopDates: [],
        };
        const { service, profileRepository } = makeService(saved);
        await service.update('ws1', {
            messages: [{ text: 'Mới', source: SRC.USER }],
        });
        expect(profileRepository.save).toHaveBeenCalledWith(
            expect.objectContaining({
                messages: [{ text: 'Mới', source: SRC.USER }],
                pillars: [{ name: 'Món mới', target: 40, source: SRC.USER }],
            })
        );
    });

    it('creates the row on the first save', async () => {
        const { service, profileRepository } = makeService();
        await service.update('ws1', {
            shopDates: [
                { name: 'Sinh nhật quán', month: 1, day: 12, year: null },
            ],
        });
        expect(profileRepository.create).toHaveBeenCalledWith({
            workspace: { id: 'ws1' },
            shopDates: [
                { name: 'Sinh nhật quán', month: 1, day: 12, year: null },
            ],
        });
    });

    it('gives the writers the agent voice in the prompt block', async () => {
        const { service } = makeService();
        const block = await service.prompt('ws1');
        expect(block).toContain('xưng "em", gọi khách là "anh chị"');
    });

    it('lists the next 30 days of occasions with the posts going out and Gợi ý waiting', async () => {
        const { service, postRepository } = makeService();
        const days = await service.occasions(
            'ws1',
            new Date('2026-12-25T03:00:00Z')
        );
        expect(days).toEqual([
            {
                date: '2027-01-01',
                name: 'Tết Dương lịch',
                shop: false,
                posts: 2,
                suggested: 1,
            },
        ]);
        const [, from, to, zone] = postRepository.countByDay.mock
            .calls[0] as unknown as [string, Date, Date, string];
        expect(from.toISOString()).toBe('2026-12-31T17:00:00.000Z');
        expect(to.toISOString()).toBe('2027-01-01T17:00:00.000Z');
        expect(zone).toBe('Asia/Ho_Chi_Minh');
    });
});
