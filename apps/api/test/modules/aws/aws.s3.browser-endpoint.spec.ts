import { AwsS3Service } from '../../../src/modules/aws/services/aws.s3.service';
import { ENUM_AWS_S3_ACCESSIBILITY } from '../../../src/modules/aws/enums/aws.enum';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: jest.fn(async () => 'https://chat.example.com/signed'),
}));

const bucket = (browserEndpoint?: string) => ({
    credential: { key: 'k', secret: 's' },
    bucket: 'ecbot-private',
    region: 'us-east-1',
    endpoint: 'http://storage:7070',
    browserEndpoint,
    baseUrl: 'https://chat.example.com/ecbot-private',
});

const build = (browserEndpoint?: string) => {
    const config = {
        public: bucket(browserEndpoint),
        private: bucket(browserEndpoint),
    };
    const service = new AwsS3Service({
        get: (k: string) => (k === 'aws.s3.presignExpired' ? 1800 : config),
    } as any);
    service.onModuleInit();
    return { service, config: config as any };
};

describe('AwsS3Service browser endpoint', () => {
    it('signs browser links with a client on the browser endpoint', async () => {
        const { getSignedUrl } = jest.requireMock(
            '@aws-sdk/s3-request-presigner'
        );
        const { service, config } = build('https://chat.example.com');

        await service.signGetUrl('conversations/c/a.jpg', {
            access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE,
        });

        const client = getSignedUrl.mock.calls.at(-1)[0];
        expect(client).toBe(config.private.presignClient);
        expect(client).not.toBe(config.private.client);
        const endpoint = await client.config.endpoint();
        expect(endpoint.hostname).toBe('chat.example.com');
    });

    it('signs with the API client when no browser endpoint is set', async () => {
        const { getSignedUrl } = jest.requireMock(
            '@aws-sdk/s3-request-presigner'
        );
        const { service, config } = build();

        await service.signGetUrl('conversations/c/a.jpg', {
            access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE,
        });

        expect(getSignedUrl.mock.calls.at(-1)[0]).toBe(config.private.client);
    });
});
