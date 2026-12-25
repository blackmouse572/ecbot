import { UnprocessableEntityException } from '@nestjs/common';
import { ENUM_AI_USAGE_SOURCE } from 'src/app/ai-usage-meter.interface';
import { ENUM_MARKETING_DRAFT_REWRITE } from 'src/modules/marketing/enums/marketing-draft.enum';
import { MARKETING_POST_WRITE_TIMEOUT_MS } from 'src/modules/marketing/constants/marketing-post.constant';
import { ENUM_MARKETING_POST_PLATFORM as P } from 'src/modules/marketing/enums/marketing-post.enum';
import { MarketingPostVariantService } from 'src/modules/marketing/services/marketing-post-variant.service';

const USAGE = { promptTokens: 200, completionTokens: 80, totalTokens: 280 };

function makeService(
    write: (instructions: string) => string,
    budget: { allowed: boolean; reason?: string } = { allowed: true },
    profile = ''
) {
    const ai = {
        write: jest.fn(async (instructions: string) => ({
            text: write(instructions),
            usage: USAGE,
            model: 'm1',
        })),
    };
    const meter = {
        check: jest.fn(async () => budget),
        record: jest.fn(async () => undefined),
    };
    return {
        service: new MarketingPostVariantService(
            ai as any,
            { prompt: jest.fn(async () => profile) } as any,
            meter as any
        ),
        ai,
        meter,
    };
}

describe('MarketingPostVariantService', () => {
    it('writes one version per channel, in that channel style, and meters each', async () => {
        const { service, ai, meter } = makeService(i =>
            i.includes('Threads')
                ? 'Tết này tặng da khoẻ — ghé Lumi nha'
                : 'Bản Facebook'
        );
        const result = await service.write('ws1', 'Lumi Skincare', {
            text: 'Hộp quà Tết 3 món giảm 15% đến 31/12',
            platforms: [P.FACEBOOK, P.THREADS],
        });

        expect(result.variants).toEqual({
            [P.FACEBOOK]: 'Bản Facebook',
            [P.THREADS]: 'Tết này tặng da khoẻ, ghé Lumi nha',
        });
        expect(ai.write).toHaveBeenCalledTimes(2);
        const [instructions, state] = ai.write.mock.calls[1] as unknown as [
            string,
            string,
        ];
        expect(instructions).toContain('Threads');
        expect(instructions).toContain('500 characters');
        expect(state).toContain('Lumi Skincare');
        expect(state).toContain('giảm 15% đến 31/12');
        expect((ai.write.mock.calls[1] as unknown[])[2]).toBe(
            MARKETING_POST_WRITE_TIMEOUT_MS
        );
        expect(meter.record).toHaveBeenCalledTimes(2);
        expect(meter.record).toHaveBeenCalledWith({
            workspaceId: 'ws1',
            usage: USAGE,
            source: ENUM_AI_USAGE_SOURCE.MARKETING_DRAFT,
            model: 'm1',
        });
    });

    it('Sửa bản này rewrites the current version of one channel', async () => {
        const { service, ai } = makeService(() => 'Ngắn hơn');
        await service.write('ws1', 'Lumi', {
            text: 'Hộp quà Tết',
            platforms: [P.INSTAGRAM],
            previous: 'Bản Instagram cũ dài dòng',
            rewrite: ENUM_MARKETING_DRAFT_REWRITE.SHORTER,
        });
        const [instructions] = ai.write.mock.calls[0] as unknown as [string];
        expect(instructions).toContain('shorter');
        expect(instructions).toContain('Bản Instagram cũ dài dòng');
    });

    it('keeps a version within its channel limit and leaves out a channel the AI failed', async () => {
        const { service } = makeService(i =>
            i.includes('Threads') ? 'x'.repeat(900) : ''
        );
        const result = await service.write('ws1', 'Lumi', {
            text: 'Hộp quà Tết',
            platforms: [P.THREADS, P.TELEGRAM],
        });
        expect(result.variants[P.THREADS]).toHaveLength(500);
        expect(result.variants).not.toHaveProperty(P.TELEGRAM);
    });

    it('spends nothing when the plan has no AI left', async () => {
        const { service, ai } = makeService(() => 'x', {
            allowed: false,
            reason: 'QUOTA',
        });
        await expect(
            service.write('ws1', 'Lumi', { text: 'a', platforms: [P.FACEBOOK] })
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(ai.write).not.toHaveBeenCalled();
    });

    it("writes in the shop's voice from the content profile", async () => {
        const { service, ai } = makeService(
            () => 'Bản Facebook',
            { allowed: true },
            'Hồ sơ nội dung của shop:\nTuyệt đối không dùng các từ: quý khách.'
        );
        await service.write('ws1', 'Lumi', {
            text: 'Hộp quà Tết',
            platforms: [P.FACEBOOK],
        });
        const [instructions] = ai.write.mock.calls[0] as unknown as [string];
        expect(instructions).toContain(
            'Tuyệt đối không dùng các từ: quý khách.'
        );
    });
});
