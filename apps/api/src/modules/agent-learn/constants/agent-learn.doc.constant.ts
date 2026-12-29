import { WorkspaceDocParamsId } from '@app/modules/workspace/constants/workspace.doc.constant';

export const AgentLearnDocParamsId = [
    ...WorkspaceDocParamsId,
    {
        name: 'learnRunId',
        description: 'The id of the learn run',
        required: true,
        type: 'string',
    },
];
