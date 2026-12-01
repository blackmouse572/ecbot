import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const start = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("@/hooks/api", () => ({
  useStartHistoryImport: () => ({ mutateAsync: start, isPending: false }),
}));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return { ...actual, toast };
});

import { ImportStep } from "./import-step";

const pages = [
  { id: "p1", type: "FACEBOOK_PAGE", name: "Mây Mộc" },
  { id: "p2", type: "FACEBOOK_PAGE", name: "Mây Mộc Outlet" },
] as never[];

describe("ImportStep", () => {
  beforeEach(() => {
    start.mockReset().mockResolvedValue({});
    toast.error.mockReset();
  });

  it("starts fresh by default and imports nothing", async () => {
    const onDone = vi.fn();
    render(<ImportStep accounts={pages} onDone={onDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(start).not.toHaveBeenCalled();
  });

  it("imports the last 90 days for every new Page", async () => {
    const onDone = vi.fn();
    render(<ImportStep accounts={pages} onDone={onDone} />);

    fireEvent.click(screen.getByRole("radio", { name: /Import old messages/ }));
    expect(screen.getByText("2 Pages: Mây Mộc, Mây Mộc Outlet")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(start).toHaveBeenCalledWith({ accountId: "p1", days: 90 });
    expect(start).toHaveBeenCalledWith({ accountId: "p2", days: 90 });
  });

  it("moves on to the Agent step even when an import fails to start", async () => {
    start.mockRejectedValueOnce(new Error("nope"));
    const onDone = vi.fn();
    render(<ImportStep accounts={pages} onDone={onDone} />);

    fireEvent.click(screen.getByRole("radio", { name: /Import old messages/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalled();
  });
});
