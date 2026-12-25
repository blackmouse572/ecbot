import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators } from '@nestjs/common';
import { MarketingProfileDraftRequestDto } from '../dtos/request/marketing-profile.draft.request.dto';
import { MarketingProfileUpdateRequestDto } from '../dtos/request/marketing-profile.update.request.dto';
import { MarketingOccasionResponseDto } from '../dtos/response/marketing-occasion.response.dto';
import { MarketingProfileGetResponseDto } from '../dtos/response/marketing-profile.get.response.dto';

const auth = () => DocAuth({ xApiKey: true, jwtAccessToken: true });

export function MarketingProfileGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Get the content profile: messages, pillars, voice, facts, competitors, shop dates',
        }),
        DocRequest({ params: WorkspaceDocParamsId }),
        auth(),
        DocResponse<MarketingProfileGetResponseDto>('marketingProfile.get', {
            dto: MarketingProfileGetResponseDto,
        })
    );
}

export function MarketingProfileUpdateDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Save parts of the content profile; each part sent replaces the saved one',
        }),
        DocRequest({
            params: WorkspaceDocParamsId,
            dto: MarketingProfileUpdateRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        auth(),
        DocResponse<MarketingProfileGetResponseDto>('marketingProfile.update', {
            dto: MarketingProfileGetResponseDto,
        })
    );
}

export function MarketingProfileDraftDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'Start AI soạn hồ sơ: one AI call reads the shop material and fills the empty parts, in the background',
        }),
        DocRequest({
            params: WorkspaceDocParamsId,
            dto: MarketingProfileDraftRequestDto,
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
        }),
        auth(),
        DocResponse<MarketingProfileGetResponseDto>('marketingProfile.draft', {
            dto: MarketingProfileGetResponseDto,
        })
    );
}

export function MarketingProfileOccasionsDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'List holidays and shop dates in the next 30 days, with posts going out each day',
        }),
        DocRequest({ params: WorkspaceDocParamsId }),
        auth(),
        DocResponse<MarketingOccasionResponseDto>(
            'marketingProfile.occasions',
            {
                dto: MarketingOccasionResponseDto,
                isArray: true,
            }
        )
    );
}
