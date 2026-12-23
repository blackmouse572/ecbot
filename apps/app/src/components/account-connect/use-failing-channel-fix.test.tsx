import { renderHook } from "@testing-library/react";
import "@/i18n";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useFailingChannelFix } from "./use-failing-channel-fix";

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={["/acme"]}>
    <Routes>
      <Route path="/:workspaceSlug" element={children} />
    </Routes>
  </MemoryRouter>
);

const fix = (type: string) =>
  renderHook(() => useFailingChannelFix({ id: "p1", type } as never), {
    wrapper,
  }).result.current;

describe("useFailingChannelFix", () => {
  it("reconnects a channel through the account the shop signs in with", () => {
    expect(fix("ZALO_PAGE")).toEqual({
      to: "/acme/accounts/create?platform=ZALO_ACCOUNT",
      label: "Reconnect",
    });
  });

  it("sends an API channel to its callback URL, where its replies go", () => {
    expect(fix("API_CHANNEL")).toEqual({
      to: "/acme/accounts/p1/callback-url/edit",
      label: "Edit callback URL",
    });
  });

  it("offers nothing for a widget or KakaoTalk, which can't be reconnected", () => {
    expect(fix("WEBSITE_WIDGET")).toBeNull();
    expect(fix("KAKAO_CHANNEL")).toBeNull();
  });
});
