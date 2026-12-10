import {
    Doc,
    DocAuth,
    DocRequest,
} from '@app/common/doc/decorators/doc.decorator';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';
import { applyDecorators } from '@nestjs/common';
import { ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS } from '../enums/customer.enum';

const MergeSuggestionDocParamsId = [
    ...WorkspaceDocParamsId,
    { name: 'id', required: true, type: 'string' },
];

export function CustomerMergeSuggestionWorkspaceListDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'List possible duplicate customer pairs' }),
        DocRequest({
            params: WorkspaceDocParamsId,
            queries: [
                {
                    name: 'status',
                    required: false,
                    enum: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS,
                },
                { name: 'page', required: false, type: Number },
                { name: 'perPage', required: false, type: Number },
                {
                    name: 'customerId',
                    required: false,
                    type: String,
                    description: 'Only the pairs this customer is in.',
                },
            ],
        }),
        DocAuth({ xApiKey: true, jwtAccessToken: true })
    );
}

export function CustomerMergeSuggestionWorkspacePendingCustomerIdsDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'List customer ids that have a pending merge pair' }),
        DocRequest({ params: WorkspaceDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true })
    );
}

export function CustomerMergeSuggestionWorkspaceGetDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Get a duplicate customer pair' }),
        DocRequest({ params: MergeSuggestionDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true })
    );
}

export function CustomerMergeSuggestionWorkspaceConfirmDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Merge a duplicate customer pair' }),
        DocRequest({ params: MergeSuggestionDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true })
    );
}

export function CustomerMergeSuggestionWorkspaceDismissDoc(): MethodDecorator {
    return applyDecorators(
        Doc({ summary: 'Dismiss a duplicate customer pair' }),
        DocRequest({ params: MergeSuggestionDocParamsId }),
        DocAuth({ xApiKey: true, jwtAccessToken: true })
    );
}
