import { UnprocessableEntityException } from '@nestjs/common';
import { MarketingPostImageService } from 'src/modules/marketing/services/marketing-post-image.service';

const upload = (over: Record<string, unknown> = {}) =>
    ({
        mimetype: 'image/jpeg',
        size: 1024,
        buffer: Buffer.from('x'),
        originalname: 'hop-qua.jpg',
        ...over,
    }) as Express.Multer.File;

function makeService() {
    const s3 = {
        putItem: jest.fn(async (file: { key: string }) => ({
            key: file.key,
            completedUrl: `https://bucket.example.com/${file.key}`,
            cdnUrl: `https://cdn.example.com/${file.key}`,
        })),
    };
    return { service: new MarketingPostImageService(s3 as any), s3 };
}

describe('MarketingPostImageService.save', () => {
    it('stores the picture where channels can fetch it and returns its link', async () => {
        const { service, s3 } = makeService();

        const url = await service.save('ws1', upload());

        const key = s3.putItem.mock.calls[0][0].key;
        expect(key).toMatch(/^workspace\/ws1\/marketing-post\/[\w-]+\.jpg$/);
        expect(s3.putItem).toHaveBeenCalledWith({
            key,
            file: Buffer.from('x'),
            size: 1024,
            mime: 'image/jpeg',
        });
        expect(url).toBe(`https://cdn.example.com/${key}`);
    });

    it('refuses anything but a JPEG (all Instagram takes) or a file over 8 MB', async () => {
        const { service, s3 } = makeService();

        await expect(
            service.save('ws1', upload({ mimetype: 'image/png' }))
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        await expect(
            service.save('ws1', upload({ mimetype: 'application/pdf' }))
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        await expect(
            service.save('ws1', upload({ size: 9 * 1024 * 1024 }))
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(s3.putItem).not.toHaveBeenCalled();
    });
});
