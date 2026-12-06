import { avatarCdnRewriteQueries } from '../../../migrations/20261205133817_avatar_cdn_urls';

describe('avatar CDN backfill migration', () => {
    const env = {
        AWS_S3_PUBLIC_BUCKET: 'eccho-prod-public',
        AWS_S3_PUBLIC_REGION: 'auto',
        AWS_S3_PUBLIC_CDN: 'storage.ecbot.dev',
    };

    it('rewrites the old S3 API host for workspace and user avatars', () => {
        const queries = avatarCdnRewriteQueries(env);

        expect(queries).toHaveLength(2);
        expect(queries.map(query => query.sql)).toEqual([
            expect.stringContaining('"workspaces"'),
            expect.stringContaining('"users"'),
        ]);
        for (const query of queries) {
            expect(query.sql).toContain(
                "'https://eccho-prod-public.s3.auto.amazonaws.com/'"
            );
            expect(query.sql).toContain("'https://storage.ecbot.dev/'");
            expect(query.sql).toContain(
                "'https://eccho-prod-public.s3.auto.amazonaws.com/%'"
            );
        }
    });

    it('does nothing when the deployment has no public CDN', () => {
        expect(
            avatarCdnRewriteQueries({
                AWS_S3_PUBLIC_BUCKET: 'eccho-prod-public',
                AWS_S3_PUBLIC_REGION: 'auto',
            })
        ).toEqual([]);
    });
});
