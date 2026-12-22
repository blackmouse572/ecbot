import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  saved: [] as { enabled?: boolean }[],
  saveError: null as unknown,
  tools: [] as { id: string; displayName: string }[],
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("@/hooks/api/orders", () => ({
  useUpdateOrderSettings: (workspace: string) => ({
    mutateAsync: async (body: { enabled?: boolean }) => {
      if (state.saveError) throw state.saveError;
      state.saved.push({ ...body, workspace } as never);
      return body;
    },
    isPending: false,
  }),
}));
vi.mock("@/hooks/api/tools", () => ({
  useListTools: () => ({ tools: state.tools }),
}));
vi.mock("@/analytics/use-track-once", () => ({ useTrackOnce: () => {} }));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return { ...actual, toast };
});

import { OnboardOrders } from "./onboard-orders";

const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/onboard/orders" element={<OnboardOrders />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

const START =
  "/onboard/orders?workspace=lumi&template=restaurant&businessName=Lumi";

describe("OnboardOrders", () => {
  beforeEach(() => {
    state.saved = [];
    state.saveError = null;
    state.tools = [];
    toast.error.mockReset();
  });

  it("starts on Ecbot records orders and turns order management on", async () => {
    renderAt(START);

    expect(
      screen.getByRole("radio", { name: /Ecbot records orders/ }),
    ).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(screen.getByTestId("where").textContent).toBe(
        "/lumi/chatbot/create?template=restaurant&businessName=Lumi",
      ),
    );
    expect(state.saved).toEqual([{ enabled: true, workspace: "lumi" }]);
  });

  it("turns order management off for a shop with its own system, even on Later", async () => {
    renderAt(START);

    fireEvent.click(
      screen.getByRole("radio", { name: /Send orders to my system/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Later" }));

    await waitFor(() =>
      expect(screen.getByTestId("where").textContent).toMatch(
        /^\/lumi\/chatbot\/create\?/,
      ),
    );
    expect(state.saved).toEqual([{ enabled: false, workspace: "lumi" }]);
  });

  it("links each connect row to the tool flow, coming back to this pick", () => {
    renderAt(`${START}&mode=system`);

    const href = screen
      .getByRole("link", { name: "Connect" })
      .getAttribute("href")!;
    const [path, query] = href.split("?");
    const params = new URLSearchParams(query);

    expect(path).toBe("/lumi/tools/new");
    expect(params.get("type")).toBe("mcp");
    expect(params.get("returnTo")).toBe(`${START}&mode=system`);
  });

  it("links the footnote to the orders docs", () => {
    renderAt(START);

    expect(
      screen.getByRole("link", { name: "Learn more" }).getAttribute("href"),
    ).toMatch(/\/en\/docs\/marketing\/orders$/);
  });

  it("lists the tools already connected", () => {
    state.tools = [{ id: "t1", displayName: "KiotViet" }];
    renderAt(`${START}&mode=system`);

    expect(screen.getByText("Connected: KiotViet")).toBeTruthy();
  });

  it("stays on the screen when the choice can't be saved", async () => {
    state.saveError = new Error("network");
    renderAt(START);

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.queryByTestId("where")).toBeNull();
  });

  it("sends a link without a workspace back to sign-up", () => {
    renderAt("/onboard/orders");

    expect(screen.getByTestId("where").textContent).toBe("/onboard");
  });
});
