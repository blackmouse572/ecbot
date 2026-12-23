/** A follow-up the operator asked to see, and when they asked. */
export interface FollowupHighlight {
  followupId: string;
  at: number;
}

/** A Lọc nhanh item: one job the owner opens Hội thoại for. */
export type QuickFilter = "waiting" | "pendingOrder" | "openGap" | "resolved";

/** A channel or an agent picked in the second column. */
export interface FilterSource {
  kind: "account" | "chatbot";
  id: string;
}
