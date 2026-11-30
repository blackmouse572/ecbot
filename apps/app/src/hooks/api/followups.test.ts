import { describe, expect, it } from "vitest";
import { pendingFollowups, type FollowupListResponseDto } from "./followups";

const followup = (
  followupId: string,
  status: FollowupListResponseDto["status"],
  scheduledAt: string,
) => ({ followupId, status, scheduledAt }) as FollowupListResponseDto;

// Cloud Tasks retries a failed delivery, so a FAILED follow-up can still go
// out and can still be cancelled: it stays with the pending ones.
describe("pendingFollowups", () => {
  it("keeps scheduled and failed follow-ups, soonest first", () => {
    const rows = [
      followup("later", "SCHEDULED", "2026-12-01T10:00:00.000Z"),
      followup("sent", "COMPLETED", "2026-11-29T08:00:00.000Z"),
      followup("retrying", "FAILED", "2026-11-29T09:00:00.000Z"),
      followup("cancelled", "CANCELLED", "2026-11-30T09:00:00.000Z"),
    ];

    expect(pendingFollowups(rows).map((f) => f.followupId)).toEqual([
      "retrying",
      "later",
    ]);
  });
});
