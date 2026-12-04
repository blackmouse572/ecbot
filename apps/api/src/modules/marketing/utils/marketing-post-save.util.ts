import { MarketingPostSaveRequestDto } from '../dtos/request/marketing-post.save.request.dto';
import { IMarketingPostSave } from '../interfaces/marketing-post.interface';

/** Soạn bài as the service saves it: left out means none, and post now. */
export function toMarketingPostSave(
    body: MarketingPostSaveRequestDto
): IMarketingPostSave {
    return {
        text: body.text,
        imageUrls: body.imageUrls ?? [],
        variants: body.variants ?? {},
        accountIds: body.accountIds,
        publishAt: body.publishAt ?? null,
        draft: body.draft ?? false,
    };
}
