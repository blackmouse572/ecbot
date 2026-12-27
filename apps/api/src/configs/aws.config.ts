import { registerAs } from '@nestjs/config';

/**
 * Object link host for a bucket. A custom endpoint (R2, MinIO) is path-style,
 * so the bucket is part of the URL; the AWS default is virtual-host style.
 * Building the AWS host for a custom endpoint produced links to
 * `<bucket>.s3.auto.amazonaws.com`, a host that does not resolve.
 */
export const buildS3BaseUrl = (
    bucket: string,
    region?: string,
    endpoint?: string
): string =>
    endpoint
        ? `${endpoint.replace(/\/+$/, '')}/${bucket}`
        : `https://${bucket}.s3.${region}.amazonaws.com`;

// `browserEndpoint` is the address browsers and the model provider reach the
// bucket on, when it differs from the one the API calls: the self-host
// Compose file runs storage on the internal network (storage:7070) and Caddy
// serves it on SITE_URL. Links and presigned URLs are signed for that host.
export default registerAs('aws', (): Record<string, any> => {
    const publicBucket = process.env.AWS_S3_PUBLIC_BUCKET ?? 'bucketPublic';
    const privateBucket = process.env.AWS_S3_PRIVATE_BUCKET ?? 'bucketPrivate';

    return {
        s3: {
            presignExpired: 30 * 60, // 30 mins
            config: {
                public: {
                    credential: {
                        key: process.env.AWS_S3_PUBLIC_CREDENTIAL_KEY,
                        secret: process.env.AWS_S3_PUBLIC_CREDENTIAL_SECRET,
                    },
                    bucket: publicBucket,
                    region: process.env.AWS_S3_PUBLIC_REGION,
                    endpoint: process.env.AWS_S3_PUBLIC_ENDPOINT,
                    browserEndpoint:
                        process.env.AWS_S3_PUBLIC_BROWSER_ENDPOINT || undefined,
                    baseUrl: buildS3BaseUrl(
                        publicBucket,
                        process.env.AWS_S3_PUBLIC_REGION,
                        process.env.AWS_S3_PUBLIC_BROWSER_ENDPOINT ||
                            process.env.AWS_S3_PUBLIC_ENDPOINT
                    ),
                    cdnUrl: process.env.AWS_S3_PUBLIC_CDN
                        ? `https://${process.env.AWS_S3_PUBLIC_CDN}`
                        : undefined,
                },
                private: {
                    credential: {
                        key: process.env.AWS_S3_PRIVATE_CREDENTIAL_KEY,
                        secret: process.env.AWS_S3_PRIVATE_CREDENTIAL_SECRET,
                    },
                    bucket: privateBucket,
                    region: process.env.AWS_S3_PRIVATE_REGION,
                    endpoint: process.env.AWS_S3_PRIVATE_ENDPOINT,
                    browserEndpoint:
                        process.env.AWS_S3_PRIVATE_BROWSER_ENDPOINT ||
                        undefined,
                    baseUrl: buildS3BaseUrl(
                        privateBucket,
                        process.env.AWS_S3_PRIVATE_REGION,
                        process.env.AWS_S3_PRIVATE_BROWSER_ENDPOINT ||
                            process.env.AWS_S3_PRIVATE_ENDPOINT
                    ),
                    cdnUrl: process.env.AWS_S3_PRIVATE_CDN
                        ? `https://${process.env.AWS_S3_PRIVATE_CDN}`
                        : undefined,
                },
            },
        },
        ses: {
            credential: {
                key: process.env.AWS_SES_CREDENTIAL_KEY,
                secret: process.env.AWS_SES_CREDENTIAL_SECRET,
            },
            region: process.env.AWS_SES_REGION,
        },
        pinpoint: {
            credential: {
                key: process.env.AWS_PINPOINT_CREDENTIAL_KEY,
                secret: process.env.AWS_PINPOINT_CREDENTIAL_SECRET,
            },
            region: process.env.AWS_PINPOINT_REGION,
            applicationId: process.env.AWS_PINPOINT_APPLICATION_ID,
        },
    };
});
