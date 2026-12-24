import {
    Doc,
    DocAuth,
    DocGuard,
    DocRequest,
    DocResponse,
    DocResponsePaging,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators } from '@nestjs/common';
import {
    KnowledgeGapDocParamsGap,
    KnowledgeGapDocQueryConversation,
} from '../constants/knowledge-base.doc.constant';
import { KnowledgeGapAnswerRequestDto } from '../dtos/request/knowledge-gap.answer.request.dto';
import { KnowledgeGapResponseDto } from '../dtos/response/knowledge-gap.response.dto';

export function KnowledgeGapWorkspaceListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                'list open questions the agents could not answer, most asked first',
        }),
        DocRequest({
            params: [...WorkspaceDocParamsId],
            queries: KnowledgeGapDocQueryConversation,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponsePaging<KnowledgeGapResponseDto>('knowledgeGap.list', {
            dto: KnowledgeGapResponseDto,
        })
    );
}

export function KnowledgeGapWorkspaceAnswerDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary:
                "add the answer to the agent's FAQ item and close the question",
        }),
        DocRequest({
            params: [...WorkspaceDocParamsId, ...KnowledgeGapDocParamsGap],
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: KnowledgeGapAnswerRequestDto,
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('knowledgeGap.answer')
    );
}

export function KnowledgeGapWorkspaceDismissDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'skip a question so it never shows again' }),
        DocRequest({
            params: [...WorkspaceDocParamsId, ...KnowledgeGapDocParamsGap],
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true }),
        DocGuard({ policy: true }),
        DocResponse('knowledgeGap.dismiss')
    );
}
