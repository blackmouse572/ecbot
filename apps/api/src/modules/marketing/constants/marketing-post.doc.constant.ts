export const MARKETING_POST_PARAM = 'post';

export const MarketingPostDocParamsId = [
    {
        name: MARKETING_POST_PARAM,
        description: 'The ID of the post',
        required: true,
        type: 'string',
    },
];

export const MarketingPostDocQueryList = [
    {
        name: 'status',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: 'SCHEDULED',
        description:
            "SUGGESTED (Gợi ý), DRAFT (Bản nháp), SCHEDULED (Lên lịch), PUBLISHING, PUBLISHED (Đã đăng) and/or FAILED (Lỗi), with ',' delimiter",
    },
    {
        name: 'scheduledAt',
        allowEmptyValue: true,
        required: false,
        type: 'string',
        example: JSON.stringify({ $gte: '2026-12-14', $lte: '2026-12-20' }),
        description:
            'Posts whose time falls in this range, JSON string with $gte/$lte ISO dates (whole days, UTC); drafts have no time and never match',
    },
];
