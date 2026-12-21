import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => {
  const form = {
    appendToDom: vi.fn(),
    open: vi.fn(),
    removeFromDom: vi.fn(),
  };
  const feedback = { createForm: vi.fn(async (_options: unknown) => form) };
  return {
    form,
    feedback,
    init: vi.fn(),
    feedbackIntegration: vi.fn((options: unknown) => ({ options })),
    getFeedback: vi.fn(() => feedback),
    setUser: vi.fn(),
    setTag: vi.fn(),
  };
});

vi.mock("@sentry/react", () => sentry);

import {
  bugReportAvailable,
  canReport,
  identifyForErrorTracking,
  openBugReport,
  startErrorTracking,
  tagWorkspaceForErrorTracking,
} from "./error-tracking";

const DSN = "https://key@o1.ingest.sentry.io/2";

describe("canReport", () => {
  it("reports from the dashboard once a DSN is set", () => {
    expect(canReport(DSN, "/w/kunmart/conversations", false)).toBe(true);
  });

  it("stays off without a DSN", () => {
    expect(canReport(undefined, "/w/kunmart", false)).toBe(false);
    expect(canReport("", "/w/kunmart", false)).toBe(false);
  });

  it("never reports while staff impersonate a member", () => {
    expect(canReport(DSN, "/w/kunmart", true)).toBe(false);
  });

  it("never reports from the website widget or a shared preview", () => {
    expect(canReport(DSN, "/widget/abc", false)).toBe(false);
    expect(canReport(DSN, "/preview/abc", false)).toBe(false);
  });
});

describe("error tracking", () => {
  beforeEach(() => vi.clearAllMocks());

  it("does nothing, and loads nothing, when it cannot report", async () => {
    startErrorTracking(undefined, "/w/kunmart", false);

    await openBugReport({ formTitle: "Báo lỗi" });
    await identifyForErrorTracking({ id: "u1", email: "a@b.vn" });

    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.feedback.createForm).not.toHaveBeenCalled();
    expect(sentry.setUser).not.toHaveBeenCalled();
  });

  it("starts Sentry with the feedback form kept off screen until asked", async () => {
    startErrorTracking(DSN, "/w/kunmart", false);
    await identifyForErrorTracking(undefined);

    expect(sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: DSN }),
    );
    expect(sentry.feedbackIntegration).toHaveBeenCalledWith(
      expect.objectContaining({
        autoInject: false,
        showName: false,
        showEmail: false,
      }),
    );
  });

  it("opens a bug report form with the given labels", async () => {
    startErrorTracking(DSN, "/w/kunmart", false);

    await openBugReport({ formTitle: "Báo lỗi" });

    expect(sentry.feedback.createForm).toHaveBeenCalledWith(
      expect.objectContaining({ formTitle: "Báo lỗi" }),
    );
    expect(sentry.form.appendToDom).toHaveBeenCalled();
    expect(sentry.form.open).toHaveBeenCalled();
  });

  it("removes the form once a report is sent or the form is closed", async () => {
    startErrorTracking(DSN, "/w/kunmart", false);

    await openBugReport({ formTitle: "Báo lỗi" });
    const options = sentry.feedback.createForm.mock.calls[0][0] as {
      onFormSubmitted: () => void;
      onFormClose: () => void;
    };
    options.onFormSubmitted();
    options.onFormClose();

    expect(sentry.form.removeFromDom).toHaveBeenCalledTimes(2);
  });

  it("turns itself off when Sentry fails to start", async () => {
    sentry.init.mockImplementationOnce(() => {
      throw new Error("blocked");
    });
    startErrorTracking(DSN, "/w/kunmart", false);

    await expect(identifyForErrorTracking(undefined)).resolves.toBeUndefined();
    expect(bugReportAvailable()).toBe(false);
  });

  it("tags reports with the signed-in user and workspace", async () => {
    startErrorTracking(DSN, "/w/kunmart", false);

    await identifyForErrorTracking({ id: "u1", email: "a@b.vn", name: "Lan" });
    await tagWorkspaceForErrorTracking("kunmart");

    expect(sentry.setUser).toHaveBeenCalledWith({
      id: "u1",
      email: "a@b.vn",
      username: "Lan",
    });
    expect(sentry.setTag).toHaveBeenCalledWith("workspace", "kunmart");
  });

  it("clears the user on sign out", async () => {
    startErrorTracking(DSN, "/w/kunmart", false);

    await identifyForErrorTracking(undefined);

    expect(sentry.setUser).toHaveBeenCalledWith(null);
  });
});

describe("ignored errors", () => {
  // Messenger, Instagram and similar in-app browsers inject a script that posts
  // to the native app through window.webkit.messageHandlers. When that bridge is
  // missing it throws inside the injected script, which is not our code.
  it("drops the in-app browser bridge error injected into the page", async () => {
    vi.clearAllMocks();
    startErrorTracking(DSN, "/w/kunmart", false);
    await identifyForErrorTracking(undefined);

    const { ignoreErrors } = sentry.init.mock.calls[0][0] as {
      ignoreErrors: RegExp[];
    };
    const ignored = (message: string) =>
      ignoreErrors.some((pattern) => pattern.test(message));

    expect(
      ignored(
        "undefined is not an object (evaluating 'window.webkit.messageHandlers')",
      ),
    ).toBe(true);
    expect(ignored("undefined is not an object (evaluating 'a.b')")).toBe(
      false,
    );
  });
});

describe("Sentry tunnel", () => {
  async function initOptions(prod: boolean) {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("PROD", prod);
    const fresh = await import("./error-tracking");
    fresh.startErrorTracking(DSN, "/w/kunmart", false);
    await fresh.identifyForErrorTracking(undefined);
    vi.unstubAllEnvs();
    return sentry.init.mock.calls[0][0];
  }

  // Tracking protection and ad blockers drop *.ingest.sentry.io.
  it("sends built apps through the app's own origin", async () => {
    expect(await initOptions(true)).toMatchObject({
      tunnel: "/api/diagnostics",
    });
  });

  // `pnpm dev` serves no worker, so the tunnel would 404 there.
  it("keeps the direct DSN in dev", async () => {
    expect((await initOptions(false)).tunnel).toBeUndefined();
  });
});
