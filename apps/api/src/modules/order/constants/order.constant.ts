import {
    ENUM_POLICY_ACTION,
    ENUM_POLICY_SUBJECT,
} from '@app/modules/policy/enums/policy.enum';

// A product group's learned repurchase cycle is used only once there are at
// least this many pairs of consecutive confirmed orders to take a median of.
export const ORDER_LEARNED_CYCLE_MIN_PAIRS = 5;

export const ORDER_DEFAULT_CURRENCY = 'VND';

// A sale read from chat this many days after a confirmed purchase is taken
// as that purchase again ("nhận hàng rồi"), not a new one.
export const ORDER_CHAT_SALE_REPEAT_GUARD_DAYS = 14;
// The chat line a maybe draft keeps as its note ("Có thể đã mua" card).
export const ORDER_CHAT_SALE_QUOTE_MAX = 500;

// A generated order code is the workspace's prefix and its next number:
// DH-0001 ("đơn hàng") until the shop sets its own, like LUMI-0042.
export const ORDER_CODE_PREFIX = 'DH';
export const ORDER_CODE_PREFIX_PATTERN = /^[A-Z0-9]{1,8}$/;
export const ORDER_CODE_NUMBER_DIGITS = 4;
// Numbers to try before giving up, when imported orders already use some.
export const ORDER_CODE_ATTEMPTS = 5;

// Orders have their own permission, one action per verb like the customer
// routes. Product groups are read and created with ORDER (Sales picks or adds
// them on an order) and changed with MARKETING (image, link and repurchase
// cycle feed campaigns).
export const ORDER_ABILITY_READ = {
    subject: ENUM_POLICY_SUBJECT.ORDER,
    action: [ENUM_POLICY_ACTION.READ],
};
export const ORDER_ABILITY_CREATE = {
    subject: ENUM_POLICY_SUBJECT.ORDER,
    action: [ENUM_POLICY_ACTION.CREATE],
};
export const ORDER_ABILITY_UPDATE = {
    subject: ENUM_POLICY_SUBJECT.ORDER,
    action: [ENUM_POLICY_ACTION.UPDATE],
};
export const ORDER_ABILITY_DELETE = {
    subject: ENUM_POLICY_SUBJECT.ORDER,
    action: [ENUM_POLICY_ACTION.DELETE],
};
export const PRODUCT_GROUP_ABILITY_UPDATE = {
    subject: ENUM_POLICY_SUBJECT.MARKETING,
    action: [ENUM_POLICY_ACTION.UPDATE],
};
export const PRODUCT_GROUP_ABILITY_DELETE = {
    subject: ENUM_POLICY_SUBJECT.MARKETING,
    action: [ENUM_POLICY_ACTION.DELETE],
};

// Rows per import request; a bigger file is sent in several requests. Each
// order is a few sequential queries, so this keeps one request to seconds.
export const ORDER_IMPORT_MAX_ROWS = 200;

// Items the bot may note on one chat order.
export const ORDER_CHAT_MAX_ITEMS = 50;

// Why an import row was not imported, as the preview and result report it.
export const ORDER_IMPORT_INVALID_REASONS = [
    'missingPhone',
    'badDate',
    'badNumber',
    'empty',
    'customerLimit',
    'failed',
] as const;

/** Product group photos, like profile photos. */
export const PRODUCT_GROUP_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
