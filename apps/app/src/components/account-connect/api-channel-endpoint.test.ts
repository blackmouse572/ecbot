import { afterEach, describe, expect, it, vi } from "vitest";
import { apiChannelEndpoint } from "./api-channel-endpoint";

describe("apiChannelEndpoint", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["https://api.example.com", "https://api.example.com/"])(
    "joins the message path to the API URL %s",
    (url) => {
      vi.stubEnv("VITE_API_URL", url);
      expect(apiChannelEndpoint()).toBe(
        "https://api.example.com/api/v1/client/channels/api/messages",
      );
    },
  );
});
