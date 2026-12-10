import { describe, expect, it } from "vitest";
import { toChatbotListQuery } from "./use-chatbot-table-query";

// The list endpoint's enum filters split one comma-separated value; an array
// would be sent as repeated params (status=A&status=B), which the API can't read.
describe("toChatbotListQuery", () => {
  it("keeps multi-select facets as one comma-separated value", () => {
    const { searchParams } = toChatbotListQuery(
      { status: "ACTIVE,INACTIVE", type: "SALES,SUPPORT" },
      20,
    );

    expect(searchParams.status).toBe("ACTIVE,INACTIVE");
    expect(searchParams.type).toBe("SALES,SUPPORT");
  });
});
