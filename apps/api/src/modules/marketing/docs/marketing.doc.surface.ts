import { DocAuth } from '@app/common/doc/decorators/doc.decorator';
import { ApiParamOptions } from '@nestjs/swagger';
import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';

/**
 * Marketing routes exist on two surfaces: the workspace routes take
 * `:workspace` and a signed-in member, the client routes an API key only.
 */
export type MarketingDocSurface = 'workspace' | 'client';

export const marketingDocAuth = (surface: MarketingDocSurface) =>
    surface === 'client'
        ? DocAuth({ xApiKey: true })
        : DocAuth({ xApiKey: true, jwtAccessToken: true });

export const marketingDocParams = (
    surface: MarketingDocSurface,
    extra: ApiParamOptions[] = []
): ApiParamOptions[] => [
    ...(surface === 'workspace' ? WorkspaceDocParamsId : []),
    ...extra,
];
