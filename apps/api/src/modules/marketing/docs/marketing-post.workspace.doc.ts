import { MarketingPostSuggestSettingsRequestDto } from '../dtos/request/marketing-post.suggest-settings.request.dto';
import { MarketingPostSuggestSettingsResponseDto } from '../dtos/response/marketing-post.suggest-settings.response.dto';
import {
    Doc,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import {
    MarketingDocSurface,
    marketingDocAuth,
    marketingDocParams,
} from './marketing.doc.surface';
import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
    MarketingPostDocParamsId,
    MarketingPostDocQueryList,
} from '../constants/marketing-post.doc.constant';
import { MarketingPostSaveRequestDto } from '../dtos/request/marketing-post.save.request.dto';
import { MarketingPostVariantsRequestDto } from '../dtos/request/marketing-post.variants.request.dto';
import { MarketingPostOccasionRequestDto } from '../dtos/request/marketing-post.occasion.request.dto';
import {
    MarketingPostCountsResponseDto,
    MarketingPostGetResponseDto,
} from '../dtos/response/marketing-post.get.response.dto';
import { MarketingPostVariantsResponseDto } from '../dtos/response/marketing-post.variants.response.dto';
import { MarketingPostImageRequestDto } from '../dtos/request/marketing-post.image.request.dto';
import { MarketingPostImageResponseDto } from '../dtos/response/marketing-post.image.response.dto';

export function MarketingPostCreateDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Post to channels now, at a set time, or keep it as a draft',
        }),
        DocRequest({
            params: marketingDocParams(surface),
            dto: MarketingPostSaveRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostGetResponseDto>('marketingPost.create', {
            dto: MarketingPostGetResponseDto,
            httpStatus: HttpStatus.CREATED,
        })
    );
}

export function MarketingPostImageDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'upload a picture for a post',
            description:
                'Stores one JPEG (up to 8 MB) where every channel can fetch it and returns its link; send it back in `imageUrls`. Anything else is refused (422).',
        }),
        DocRequest({
            params: marketingDocParams(surface),
            dto: MarketingPostImageRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.FORM_DATA,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostImageResponseDto>('marketingPost.image', {
            dto: MarketingPostImageResponseDto,
        })
    );
}

export function MarketingPostVariantsDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'AI writes the post once per channel' }),
        DocRequest({
            params: marketingDocParams(surface),
            dto: MarketingPostVariantsRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostVariantsResponseDto>(
            'marketingPost.variants',
            { dto: MarketingPostVariantsResponseDto }
        )
    );
}

export function MarketingPostListDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Bài đăng: every post, with where it went' }),
        DocRequest({
            params: marketingDocParams(surface),
            queries: MarketingPostDocQueryList,
        }),
        marketingDocAuth(surface),
        DocResponsePaging<MarketingPostGetResponseDto>('marketingPost.list', {
            dto: MarketingPostGetResponseDto,
        })
    );
}

export function MarketingPostCountsDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'How many posts are in each status, for the tabs' }),
        DocRequest({ params: marketingDocParams(surface) }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostCountsResponseDto>('marketingPost.counts', {
            dto: MarketingPostCountsResponseDto,
        })
    );
}

export function MarketingPostGetDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'One post, with its result on each channel' }),
        DocRequest({
            params: marketingDocParams(surface, MarketingPostDocParamsId),
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostGetResponseDto>('marketingPost.get', {
            dto: MarketingPostGetResponseDto,
        })
    );
}

export function MarketingPostUpdateDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Edit a draft or a scheduled post' }),
        DocRequest({
            params: marketingDocParams(surface, MarketingPostDocParamsId),
            dto: MarketingPostSaveRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostGetResponseDto>('marketingPost.update', {
            dto: MarketingPostGetResponseDto,
        })
    );
}

export function MarketingPostDeleteDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Delete a post here; one already published stays on its channels',
        }),
        DocRequest({
            params: marketingDocParams(surface, MarketingPostDocParamsId),
        }),
        marketingDocAuth(surface),
        DocResponse('marketingPost.delete')
    );
}

export function MarketingPostRetryDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Thử lại: post again to the channels that failed' }),
        DocRequest({
            params: marketingDocParams(surface, MarketingPostDocParamsId),
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostGetResponseDto>('marketingPost.retry', {
            dto: MarketingPostGetResponseDto,
        })
    );
}

export function MarketingPostSuggestSettingsGetDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Cài đặt gợi ý: the weekly suggested posts settings' }),
        DocRequest({ params: marketingDocParams(surface) }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostSuggestSettingsResponseDto>(
            'marketingPost.suggestSettings.get',
            { dto: MarketingPostSuggestSettingsResponseDto }
        )
    );
}

export function MarketingPostSuggestSettingsUpdateDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'Save Cài đặt gợi ý',
            description:
                "Turning it on writes this week's suggestions right away; after that, every Monday morning. Suggestions are posts with status SUGGESTED: approve one by saving it with a time (PUT /:id), skip one with DELETE /:id.",
        }),
        DocRequest({
            params: marketingDocParams(surface),
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: MarketingPostSuggestSettingsRequestDto,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostSuggestSettingsResponseDto>(
            'marketingPost.suggestSettings.update',
            { dto: MarketingPostSuggestSettingsResponseDto }
        )
    );
}

export function MarketingPostOccasionDoc(
    surface: MarketingDocSurface = 'workspace'
): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'AI writes one post for a Dịp sắp tới date, waiting in Gợi ý',
        }),
        DocRequest({
            params: marketingDocParams(surface),
            dto: MarketingPostOccasionRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        marketingDocAuth(surface),
        DocResponse<MarketingPostGetResponseDto>('marketingPost.occasion', {
            dto: MarketingPostGetResponseDto,
            httpStatus: HttpStatus.CREATED,
        })
    );
}
