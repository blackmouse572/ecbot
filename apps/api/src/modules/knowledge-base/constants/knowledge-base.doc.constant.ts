import {
    ENUM_KNOWLEDGE_BASE_ITEM_STATUS,
    ENUM_KNOWLEDGE_BASE_ITEM_STATUSES,
} from '../enums/knowledge-base-item-status.enum';
import {
    ENUM_KNOWLEDGE_BASE_ITEM_TYPE,
    ENUM_KNOWLEDGE_BASE_ITEM_TYPES,
} from '../enums/knowledge-base-item-type.enum';

export const KnowledgeBaseDocParamsKnowledgeBaseId = [
    {
        name: 'knowledgeBaseId',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: '41146d1f-be8a-4dff-bbe3-47424a374838',
    },
];

// Routes under /chatbots/:chatbotId/knowledge-items (no :id segment).
export const ChatbotKnowledgeDocParamsChatbotId = [
    {
        name: 'chatbotId',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: '8fca54a4-9e4a-4a31-990d-de34c44b1af3',
    },
];

export const KnowledgeBaseDocParamsItemId = [
    {
        name: 'id',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: 'bab80caa-50d0-496a-9d19-c8a3c3c93520',
    },
];

export const KnowledgeBaseDocParamsFolderId = [
    {
        name: 'folderId',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: '4976c652-c176-47f9-99df-3c80cb7d2223',
    },
];

export const KnowledgeBaseDocParamsTagId = [
    {
        name: 'tagId',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: 'e572d33e-dbc3-45f2-857b-1ce34654d81c',
    },
];

export const KnowledgeBaseDocQueryItemType = [
    {
        name: 'type',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: ENUM_KNOWLEDGE_BASE_ITEM_TYPES.join(','),
        description: "value with ',' delimiter",
    },
];

export const KnowledgeBaseDocQueryItemStatus = [
    {
        name: 'status',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: ENUM_KNOWLEDGE_BASE_ITEM_STATUSES.join(','),
        description: "value with ',' delimiter",
    },
];

export const KnowledgeBaseDocQueryItemTags = [
    {
        name: 'tags',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: 'FAQ,How-to,Troubleshooting',
        description:
            'comma-separated tag names to filter items that contain any of these tags',
    },
];

export const KnowledgeItemAdminDocParamsId = [
    {
        name: 'item',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: 'bab80caa-50d0-496a-9d19-c8a3c3c93520',
    },
];

// Filter query params for the admin list. The `@PaginationQueryFilter*`
// decorators emit no OpenAPI metadata, so they are declared here or
// `pnpm generate:client` drops them from the generated client.
export const KnowledgeItemAdminDocQueryFilters = [
    {
        name: 'workspace',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: '91dbd24d-0a1c-448d-b360-93b3a6c9b4bf',
        description: 'Filter by workspace id',
    },
    {
        name: 'chatbot',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: '7c1f2a3e-5b9d-4e8f-a1c2-3d4e5f6a7b8c',
        description: 'Filter by the id of a chatbot the item is linked to',
    },
    ...KnowledgeBaseDocQueryItemType,
    ...KnowledgeBaseDocQueryItemStatus,
];

// Routes under /knowledge-gaps/:gap.
export const KnowledgeGapDocParamsGap = [
    {
        name: 'gap',
        allowEmptyValue: false,
        required: true,
        type: 'string',
        example: '2b1e6f4c-7a0d-4c8e-9f51-3c2d7e9a1b60',
    },
];

export const KnowledgeGapDocQueryConversation = [
    {
        name: 'conversation',
        required: false,
        type: 'string',
        format: 'uuid',
        description:
            "Only the questions this conversation asked, for Hội thoại's Dạy bot card",
    },
];
