import { describe, expect, it } from "vitest";
import { apiChannelCurl } from "./api-channel-curl";

describe("apiChannelCurl", () => {
  it("sends a test message with the channel's own secret", () => {
    const curl = apiChannelCurl({
      accountKey: "ak-1",
      secret: "s3cret",
      text: "Hi",
    });

    expect(curl).toMatch(/^curl \S+\/client\/channels\/api\/messages \\\n/);
    expect(curl).toContain('-H "Authorization: Bearer s3cret"');
    const body = curl.slice(curl.indexOf("-d '") + 4, -1);
    expect(JSON.parse(body)).toEqual({
      accountKey: "ak-1",
      senderId: "test-01",
      text: "Hi",
    });
  });

  it("leaves a placeholder when the secret is no longer known", () => {
    expect(apiChannelCurl({ accountKey: "ak-1", text: "Hi" })).toContain(
      "Bearer <SECRET>",
    );
  });

  it("keeps an apostrophe in the message from ending the command", () => {
    expect(apiChannelCurl({ accountKey: "ak-1", text: "What's up" })).toContain(
      "What'\\''s up",
    );
  });
});
