import { S3Client } from '@aws-sdk/client-s3';
import { AwsS3Service } from '../../../src/modules/aws/services/aws.s3.service';
import { ENUM_AWS_S3_ACCESSIBILITY } from '../../../src/modules/aws/enums/aws.enum';

describe('AwsS3Service.signGetUrl with a signing time', () => {
    const client = new S3Client({
        region: 'auto',
        endpoint: 'https://r2.example.com',
        credentials: { accessKeyId: 'id', secretAccessKey: 'secret' },
    });
    const service = new AwsS3Service({
        get: (k: string) =>
            k === 'aws.s3.presignExpired'
                ? 1800
                : { private: { bucket: 'b', client } },
    } as any);
    const sign = (signingDate: Date) =>
        service.signGetUrl('conversations/c/a.jpg', {
            access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE,
            expired: 3600,
            signingDate,
        });

    it('gives the same link for the same signing time, a new one for another', async () => {
        const a = await sign(new Date('2026-12-06T10:00:00Z'));
        const b = await sign(new Date('2026-12-06T10:00:00Z'));
        const c = await sign(new Date('2026-12-06T10:30:00Z'));

        expect(a).toBe(b);
        expect(c).not.toBe(a);
        expect(a).toContain('X-Amz-Date=20261206T100000Z');
    });
});
