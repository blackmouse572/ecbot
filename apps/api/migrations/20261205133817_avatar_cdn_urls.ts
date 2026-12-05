import { Migration } from '@mikro-orm/migrations';

export interface AvatarCdnRewriteQuery {
    sql: string;
}

const sqlLiteral = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/**
 * Avatars uploaded before the CDN fix were stored under the bucket's S3 API
 * host (`<bucket>.s3.<region>.amazonaws.com`), which R2 does not serve. The
 * object keys are unchanged, so rewriting the prefix to the public CDN host
 * makes those rows readable again.
 *
 * No-op when the deployment has no separate public CDN: the old host is then
 * the public URL.
 */
export function avatarCdnRewriteQueries(
    env: NodeJS.ProcessEnv = process.env
): AvatarCdnRewriteQuery[] {
    const cdn = env.AWS_S3_PUBLIC_CDN?.trim();
    const bucket = env.AWS_S3_PUBLIC_BUCKET?.trim();
    const region = env.AWS_S3_PUBLIC_REGION?.trim();

    if (!cdn || !bucket || !region) {
        return [];
    }

    const oldBase = `https://${bucket}.s3.${region}.amazonaws.com/`;
    const newBase = `https://${cdn.replace(/\/+$/, '')}/`;

    return ['workspaces', 'users'].map(table => ({
        sql: `update "${table}" set "avatar" = replace("avatar", ${sqlLiteral(oldBase)}, ${sqlLiteral(newBase)}) where "avatar" like ${sqlLiteral(`${oldBase}%`)};`,
    }));
}

export class Migration20261205133817_avatar_cdn_urls extends Migration {
    override async up(): Promise<void> {
        for (const query of avatarCdnRewriteQueries()) {
            this.addSql(query.sql);
        }
    }

    override async down(): Promise<void> {
        // Restoring the old S3 API host would make these avatars unreadable
        // again; the rewrite is intentionally not reversed.
    }
}
