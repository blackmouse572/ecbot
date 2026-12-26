import "@/i18n";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const subscription = vi.hoisted(() => ({
  endpoint: "https://fcm.googleapis.com/fcm/send/a",
  unsubscribe: vi.fn(async () => true),
}));

vi.mock("@/modules/pwa/service-worker", () => ({
  getBrowserPushSubscription: vi.fn(async () => null),
  subscribeBrowser: vi.fn(async () => subscription),
}));
vi.mock("@/hooks/api/notifications", () => ({
  notificationQueryKey: { all: ["notifications"] },
  savePushSubscription: vi.fn(async () => ({})),
  removePushSubscription: vi.fn(async () => ({})),
  usePushPublicKey: () => ({ publicKey: "BPublic", isLoading: false }),
}));
let impersonation: unknown = null;
vi.mock("@/modules/impersonation/hooks", () => ({
  useImpersonation: () => impersonation,
}));

import { savePushSubscription } from "@/hooks/api/notifications";
import { subscribeBrowser } from "@/modules/pwa/service-worker";
import { usePushNotifications } from "@/modules/pwa/use-push-notifications";
import { PushAsk } from "./push-ask";

const inBrowser = (
  permission: NotificationPermission,
  { installed = false } = {},
) => {
  vi.stubGlobal("Notification", { permission });
  vi.stubGlobal("PushManager", {});
  vi.stubGlobal("matchMedia", () => ({ matches: installed }));
};
const click = () => userEvent.click(document.body);
const flush = () => act(() => new Promise((done) => setTimeout(done, 0)));
const popup = () => screen.queryByRole("alertdialog");

describe("PushAsk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    impersonation = null;
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {},
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("opens the browser's dialog on the first click, once", async () => {
    inBrowser("default");
    const view = render(<PushAsk />);
    expect(subscribeBrowser).not.toHaveBeenCalled();

    await click();
    await click();
    view.unmount();
    render(<PushAsk />);
    await click();

    expect(popup()).not.toBeInTheDocument();
    expect(subscribeBrowser).toHaveBeenCalledOnce();
    expect(savePushSubscription).toHaveBeenCalledWith(subscription);
  });

  it("asks with its own popup in the installed app", async () => {
    inBrowser("default", { installed: true });
    render(<PushAsk />);
    expect(popup()).toBeInTheDocument();
    expect(subscribeBrowser).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "Turn on notifications" }),
    );

    expect(popup()).not.toBeInTheDocument();
    expect(subscribeBrowser).toHaveBeenCalledOnce();
    expect(savePushSubscription).toHaveBeenCalledWith(subscription);
  });

  it("does not show the popup again after Not now", async () => {
    inBrowser("default", { installed: true });
    const view = render(<PushAsk />);
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    view.unmount();
    render(<PushAsk />);

    expect(popup()).not.toBeInTheDocument();
    expect(subscribeBrowser).not.toHaveBeenCalled();
  });

  it("turns push back on without asking when already allowed", async () => {
    inBrowser("granted");
    render(<PushAsk />);
    await flush();

    expect(savePushSubscription).toHaveBeenCalledWith(subscription);
  });

  it("stays off after the user switched it off", async () => {
    inBrowser("granted");
    const { result } = renderHook(() => usePushNotifications());
    await act(() => result.current.disable());
    render(<PushAsk />);
    await flush();

    expect(subscribeBrowser).not.toHaveBeenCalled();
  });

  it.each([
    ["blocked", "denied" as const, null],
    ["impersonating", "default" as const, { user: { id: "u2" } }],
  ])("never asks when %s", async (_, permission, as) => {
    impersonation = as;
    inBrowser(permission, { installed: true });
    render(<PushAsk />);
    await click();
    await flush();

    expect(popup()).not.toBeInTheDocument();
    expect(subscribeBrowser).not.toHaveBeenCalled();
  });
});
