import { AwsS3Service } from '@app/modules/aws/services/aws.s3.service';
import { MarketingPostImageService } from '@app/modules/marketing/services/marketing-post-image.service';
import { EntityManager, RequestContext } from '@mikro-orm/postgresql';
import { bootstrapE2E, E2EContext } from './utils/app.setup';

// Soạn bài photos against the real database: the daily cap count and the
// sweep's "no live post holds this photo" check. S3 is stubbed.
// Requires Postgres + Redis up and the DB migrated and seeded (migrate:seed:e2e for a user).
describe('E2E — Soạn bài photo cap and sweep', () => {
    let ctx: E2EContext;
    let images: MarketingPostImageService;
    let workspaceId: string;
    let otherWorkspaceId: string;
    let deleted: jest.SpyInstance;

    const sql = <T = unknown>(
        query: string,
        params: unknown[] = []
    ): Promise<T[]> =>
        ctx.app.get(EntityManager).getConnection().execute<T[]>(query, params);
    // An upload runs inside a request, with its own EntityManager.
    const save = (workspace: string, file: Express.Multer.File) =>
        RequestContext.create(ctx.app.get(EntityManager), () =>
            images.save(workspace, file)
        );
    const daysAgo = (days: number) =>
        new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const photo = async (workspace: string, name: string, days: number) => {
        await sql(
            `INSERT INTO marketing_post_images (workspace_id, key, url, created_at)
             VALUES (?, ?, ?, ?)`,
            [
                workspace,
                `workspace/${workspace}/marketing-post/${name}.jpg`,
                `https://cdn.test/${workspace}/${name}.jpg`,
                daysAgo(days),
            ]
        );
        return `https://cdn.test/${workspace}/${name}.jpg`;
    };
    // A bare workspace row is all these photos hang on; no HTTP needed.
    const workspace = async (name: string): Promise<string> => {
        const slug = `${name}-${Date.now()}`;
        const [row] = await sql<{ id: string }>(
            `INSERT INTO workspaces (name, slug, owner_id, invitation_code)
             SELECT ?, ?, id, ? FROM users ORDER BY created_at LIMIT 1
             RETURNING id`,
            [name, slug, slug.slice(-6)]
        );
        return row.id;
    };
    const post = (workspace: string, urls: string[], deletedAt?: string) =>
        sql(
            `INSERT INTO marketing_posts (workspace_id, text, image_urls, deleted_at)
             VALUES (?, 'Sale 12.12', ?::jsonb, ?)`,
            [workspace, JSON.stringify(urls), deletedAt ?? null]
        );

    beforeAll(async () => {
        ctx = await bootstrapE2E();
        images = ctx.app.get(MarketingPostImageService);
        deleted = jest
            .spyOn(AwsS3Service.prototype, 'deleteItems')
            .mockResolvedValue(undefined);
        workspaceId = await workspace('post-photos');
        otherWorkspaceId = await workspace('post-photos-other');
    });

    afterAll(async () => {
        await ctx?.close();
    });

    it('sweeps only old photos that no live post of the same shop holds', async () => {
        const used = await photo(workspaceId, 'used', 8);
        await post(workspaceId, ['https://cdn.test/x.jpg', used]);
        const unused = await photo(workspaceId, 'unused', 8);
        await photo(workspaceId, 'recent', 1);
        // Held only by a deleted post: nothing shows it any more.
        const inDeleted = await photo(workspaceId, 'in-deleted', 8);
        await post(workspaceId, [inDeleted], daysAgo(1));
        // Another shop's post holding the same link does not keep it.
        const elsewhere = await photo(workspaceId, 'elsewhere', 8);
        await post(otherWorkspaceId, [elsewhere]);

        await images.sweep(new Date());

        // Other shops' old photos in this database may go in the same run.
        const ours = (calls: jest.SpyInstance['mock']['calls']) =>
            calls
                .flatMap(call => call[0] as string[])
                .filter(key => key.startsWith(`workspace/${workspaceId}/`))
                .sort();
        const keys = ours(deleted.mock.calls);
        expect(keys).toEqual(
            [unused, inDeleted, elsewhere]
                .map(url => url.split('/').pop()!.replace('.jpg', ''))
                .map(
                    name =>
                        `workspace/${workspaceId}/marketing-post/${name}.jpg`
                )
                .sort()
        );
        const left = await sql<{ url: string }>(
            `SELECT url FROM marketing_post_images WHERE workspace_id = ? ORDER BY url`,
            [workspaceId]
        );
        expect(left.map(r => r.url)).toEqual(
            [`https://cdn.test/${workspaceId}/recent.jpg`, used].sort()
        );

        deleted.mockClear();
        await images.sweep(new Date());
        expect(ours(deleted.mock.calls)).toEqual([]);
    });

    it('counts only the last 24 hours toward the daily cap', async () => {
        for (let i = 0; i < 99; i++) {
            await photo(otherWorkspaceId, `today-${i}`, 0.5);
        }
        await photo(otherWorkspaceId, 'yesterday', 1.5);
        jest.spyOn(AwsS3Service.prototype, 'putItem').mockResolvedValue(
            {} as never
        );
        const file = {
            mimetype: 'image/jpeg',
            size: 1024,
            buffer: Buffer.from('x'),
        } as Express.Multer.File;

        await expect(save(otherWorkspaceId, file)).resolves.toMatch(
            new RegExp(`/workspace/${otherWorkspaceId}/marketing-post/`)
        );
        await expect(save(otherWorkspaceId, file)).rejects.toMatchObject({
            response: { message: 'marketingPost.error.imageLimit' },
        });
    });
});
