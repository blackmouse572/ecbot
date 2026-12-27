import { buildS3BaseUrl } from '../../../src/configs/aws.config';

describe('buildS3BaseUrl', () => {
    it('uses path-style URLs for a custom endpoint such as R2', () => {
        expect(
            buildS3BaseUrl(
                'eccho-staging-public',
                'auto',
                'https://account.r2.cloudflarestorage.com/'
            )
        ).toBe('https://account.r2.cloudflarestorage.com/eccho-staging-public');
    });

    it('keeps the AWS virtual-host host when no endpoint is set', () => {
        expect(buildS3BaseUrl('bucket', 'ap-southeast-1')).toBe(
            'https://bucket.s3.ap-southeast-1.amazonaws.com'
        );
    });
});

describe('aws config browser endpoint', () => {
    const env = { ...process.env };
    afterEach(() => {
        process.env = { ...env };
    });

    it('builds links on the browser endpoint when one is set', async () => {
        process.env.AWS_S3_PRIVATE_BUCKET = 'ecbot-private';
        process.env.AWS_S3_PRIVATE_ENDPOINT = 'http://storage:8333';
        process.env.AWS_S3_PRIVATE_BROWSER_ENDPOINT =
            'https://chat.example.com';
        const { default: awsConfig } =
            await import('../../../src/configs/aws.config');

        const config = (awsConfig as unknown as () => any)();

        expect(config.s3.config.private.endpoint).toBe('http://storage:8333');
        expect(config.s3.config.private.browserEndpoint).toBe(
            'https://chat.example.com'
        );
        expect(config.s3.config.private.baseUrl).toBe(
            'https://chat.example.com/ecbot-private'
        );
    });

    it('keeps links on the endpoint when no browser endpoint is set', async () => {
        process.env.AWS_S3_PUBLIC_BUCKET = 'pub';
        process.env.AWS_S3_PUBLIC_ENDPOINT = 'https://r2.example.com';
        delete process.env.AWS_S3_PUBLIC_BROWSER_ENDPOINT;
        const { default: awsConfig } =
            await import('../../../src/configs/aws.config');

        const config = (awsConfig as unknown as () => any)();

        expect(config.s3.config.public.browserEndpoint).toBeUndefined();
        expect(config.s3.config.public.baseUrl).toBe(
            'https://r2.example.com/pub'
        );
    });
});
