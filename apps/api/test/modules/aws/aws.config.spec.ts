import { buildS3BaseUrl } from '../../../src/configs/aws.config';

describe('buildS3BaseUrl', () => {
    it('uses path-style URLs for a custom endpoint such as R2', () => {
        expect(
            buildS3BaseUrl(
                'eccho-staging-public',
                'auto',
                'https://account.r2.cloudflarestorage.com/'
            )
        ).toBe(
            'https://account.r2.cloudflarestorage.com/eccho-staging-public'
        );
    });

    it('keeps the AWS virtual-host host when no endpoint is set', () => {
        expect(buildS3BaseUrl('bucket', 'ap-southeast-1')).toBe(
            'https://bucket.s3.ap-southeast-1.amazonaws.com'
        );
    });
});
