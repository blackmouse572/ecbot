import { AwsS3Service } from '@app/modules/aws/services/aws.s3.service';
import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
    MARKETING_POST_IMAGE_MAX_BYTES,
    MARKETING_POST_IMAGE_MIME,
} from '../constants/marketing-post.constant';

/** Ảnh, video in Soạn bài: stored public, since each channel fetches it by URL. */
@Injectable()
export class MarketingPostImageService {
    constructor(private readonly s3: AwsS3Service) {}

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
        const saved = await this.s3.putItem({
            key: `workspace/${workspaceId}/marketing-post/${randomUUID()}.jpg`,
            file: file.buffer,
            size: file.size,
            mime: file.mimetype,
        });
        return saved.cdnUrl ?? saved.completedUrl;
    }
}
