import { AwsS3Service } from '@app/modules/aws/services/aws.s3.service';
import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
    MARKETING_POST_IMAGE_DAILY_MAX,
    MARKETING_POST_IMAGE_KEEP_MS,
    MARKETING_POST_IMAGE_MAX_BYTES,
    MARKETING_POST_IMAGE_MIME,
    MARKETING_POST_IMAGE_SWEEP_BATCH,
} from '../constants/marketing-post.constant';
import { MarketingPostImageRepository } from '../repository/repositories/marketing-post-image.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Ảnh, video in Soạn bài: stored public, since each channel fetches it by URL. */
@Injectable()
export class MarketingPostImageService {
    constructor(
        private readonly s3: AwsS3Service,
        private readonly images: MarketingPostImageRepository
    ) {}

    async save(
        workspaceId: string,
        file: Express.Multer.File
    ): Promise<string> {
        if (
            file.mimetype !== MARKETING_POST_IMAGE_MIME ||
            file.size > MARKETING_POST_IMAGE_MAX_BYTES
        ) {
            throw new UnprocessableEntityException({
                statusCode: 422,
                message: 'marketingPost.error.imageNotSupported',
            });
        }
        const today = await this.images.countSince(
            workspaceId,
            new Date(Date.now() - DAY_MS)
        );
        if (today >= MARKETING_POST_IMAGE_DAILY_MAX) {
            throw new UnprocessableEntityException({
                statusCode: 422,
                message: 'marketingPost.error.imageLimit',
                _metadata: {
                    customProperty: {
                        messageProperties: {
                            max: MARKETING_POST_IMAGE_DAILY_MAX,
                        },
                    },
                },
            });
        }
        const key = `workspace/${workspaceId}/marketing-post/${randomUUID()}.jpg`;
        // Noted before the upload, so a photo the bucket holds always has a
        // row the sweep can reach; a row whose upload failed only costs the
        // sweep a no-op delete.
        const url = this.s3.getItemUrl(key);
        await this.images.record(workspaceId, key, url);
        await this.s3.putItem({
            key,
            file: file.buffer,
            size: file.size,
            mime: file.mimetype,
        });
        return url;
    }

    /** Removes photos no post has used for 7 days; returns how many went. */
    async sweep(now: Date): Promise<number> {
        const unused = await this.images.findUnused(
            new Date(now.getTime() - MARKETING_POST_IMAGE_KEEP_MS),
            MARKETING_POST_IMAGE_SWEEP_BATCH
        );
        if (!unused.length) return 0;
        await this.s3.deleteItems(unused.map(u => u.key));
        await this.images.deleteByIds(unused.map(u => u.id));
        return unused.length;
    }
}
