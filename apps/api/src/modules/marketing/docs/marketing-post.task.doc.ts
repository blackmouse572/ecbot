import {
    Doc,
    DocAuth,
    DocRequest,
    DocResponse,
} from '@app/common/doc/decorators/doc.decorator';
import { ENUM_DOC_REQUEST_BODY_TYPE } from '@app/common/doc/enums/doc.enum';
import { applyDecorators } from '@nestjs/common';
import { MarketingPostTaskDto } from '../dtos/marketing-post.task.dto';

export function MarketingPostTaskHandleDoc(): MethodDecorator {
    return applyDecorators(
        Doc({
            summary: 'Publish one marketing post (Cloud Tasks callback)',
            description:
                'Internal back-channel: Cloud Tasks POSTs here when a post is due. Not called by any client app.',
        }),
        DocRequest({
            bodyType: ENUM_DOC_REQUEST_BODY_TYPE.JSON,
            dto: MarketingPostTaskDto,
        }),
        DocAuth({ xApiKey: true }),
        DocResponse('marketingPost.task.processed')
    );
}
