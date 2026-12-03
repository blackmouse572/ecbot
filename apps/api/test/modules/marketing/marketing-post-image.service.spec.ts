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

function makeService({
    today = 0,
    unused = [] as { id: string; key: string }[],
} = {}) {
    const s3 = {
        putItem: jest.fn(async (file: { key: string }) => ({
            key: file.key,
            completedUrl: `https://bucket.example.com/${file.key}`,
            cdnUrl: `https://cdn.example.com/${file.key}`,
        })),
        deleteItems: jest.fn(async () => undefined),
        getItemUrl: jest.fn((key: string) => `https://cdn.example.com/${key}`),
    };
    const images = {
        countSince: jest.fn(
            async (_workspaceId: string, _since: Date) => today
        ),
        record: jest.fn(async () => undefined),
        findUnused: jest.fn(async () => unused),
        deleteByIds: jest.fn(async () => undefined),
    };
    return {
        service: new MarketingPostImageService(s3 as any, images as any),
        s3,
        images,
    };
}

describe('MarketingPostImageService.save', () => {
    it('stores the picture where channels can fetch it, notes it, and returns its link', async () => {
        const { service, s3, images } = makeService();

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
        expect(images.record).toHaveBeenCalledWith('ws1', key, url);
        // Noted first, so an upload whose note failed never sits unswept.
        expect(images.record.mock.invocationCallOrder[0]).toBeLessThan(
            s3.putItem.mock.invocationCallOrder[0]
        );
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

    it('stops a shop at 100 photos a day', async () => {
        const { service, s3, images } = makeService({ today: 100 });

        await expect(service.save('ws1', upload())).rejects.toMatchObject({
            response: { message: 'marketingPost.error.imageLimit' },
        });
        expect(s3.putItem).not.toHaveBeenCalled();
        const since = images.countSince.mock.calls[0][1] as Date;
        expect(Date.now() - since.getTime()).toBeCloseTo(24 * 3600_000, -3);
    });
});

describe('MarketingPostImageService.sweep', () => {
    it('deletes photos older than 7 days that no post uses, from the bucket and the list', async () => {
        const unused = [
            { id: 'i1', key: 'workspace/ws1/marketing-post/a.jpg' },
            { id: 'i2', key: 'workspace/ws2/marketing-post/b.jpg' },
        ];
        const { service, s3, images } = makeService({ unused });
        const now = new Date('2026-12-10T00:00:00Z');

        await expect(service.sweep(now)).resolves.toBe(2);

        expect(images.findUnused).toHaveBeenCalledWith(
            new Date('2026-12-03T00:00:00Z'),
            500
        );
        expect(s3.deleteItems).toHaveBeenCalledWith(unused.map(u => u.key));
        expect(images.deleteByIds).toHaveBeenCalledWith(['i1', 'i2']);
    });

    it('does nothing when every photo is used or recent', async () => {
        const { service, s3, images } = makeService();

        await expect(service.sweep(new Date())).resolves.toBe(0);

        expect(s3.deleteItems).not.toHaveBeenCalled();
        expect(images.deleteByIds).not.toHaveBeenCalled();
    });
});
