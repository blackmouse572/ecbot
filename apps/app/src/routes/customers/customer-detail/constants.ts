export const CUSTOMER_DETAIL_TABS = [
  "overview",
  "conversations",
  "orders",
  "marketing",
] as const;

export const CUSTOMER_ACTIVITY_FILTERS = [
  "all",
  "message",
  "order",
  "marketing",
] as const;

// Lines the Hoạt động card shows before, and adds on each, Xem thêm.
export const CUSTOMER_ACTIVITY_PAGE = 8;

// Hoạt động lines fade in one after another, this far apart, and only the
// first few wait: a long page never takes more than ~0.2 s to start.
export const ACTIVITY_STAGGER_MS = 30;
export const ACTIVITY_STAGGER_MAX = 6;
