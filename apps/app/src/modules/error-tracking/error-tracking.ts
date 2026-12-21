import {
  IMPERSONATION_STORAGE_KEY,
  isImpersonationActive,
  type ImpersonationSession,
} from "@/modules/impersonation/state";

type SentryModule = typeof import("@sentry/react");

/** Text shown in the bug report form, translated by the caller. */
export type BugReportLabels = {
  formTitle?: string;
  messageLabel?: string;
  messagePlaceholder?: string;
  isRequiredLabel?: string;
  addScreenshotButtonLabel?: string;
  removeScreenshotButtonLabel?: string;
  highlightToolText?: string;
  hideToolText?: string;
  removeHighlightText?: string;
  confirmButtonLabel?: string;
  submitButtonLabel?: string;
  cancelButtonLabel?: string;
  successMessageText?: string;
};

export type ErrorTrackingUser = { id: string; email?: string; name?: string };

/**
 * The website widget runs on a shop's own site for its shoppers, and a shared
 * preview is anonymous: neither reports to our Sentry. Nor does impersonation,
 * which is staff acting as a member (as in analytics).
 */
const NEVER_REPORT = [
  /^\/widget(\/|$)/,
  /^\/preview(\/|$)/,
  /^\/impersonate(\/|$)/,
];

/**
 * In-app browsers (Messenger, Instagram and the like) inject a script that posts
 * to the native app through `window.webkit.messageHandlers`. It throws when that
 * bridge is missing, and the error lands on our page though the code is not ours.
 */
const IGNORED_ERRORS = [/window\.webkit\.messageHandlers/];

function impersonating(): boolean {
  try {
    const raw = sessionStorage.getItem(IMPERSONATION_STORAGE_KEY);
    return isImpersonationActive(
      raw ? (JSON.parse(raw) as ImpersonationSession) : null,
    );
  } catch {
    return false;
  }
}

export function canReport(
  dsn: string | undefined,
  pathname: string,
  isImpersonating: boolean,
): boolean {
  return (
    Boolean(dsn) &&
    !isImpersonating &&
    !NEVER_REPORT.some((re) => re.test(pathname))
  );
}

/**
 * The form renders in Sentry's shadow root, which still inherits our CSS
 * variables: point it at the `ui-` tokens so it follows the app's theme and
 * uses our primary button, whatever the OS colour scheme.
 */
const THEME = {
  background: "var(--bg-base)",
  foreground: "var(--fg-base)",
  accentBackground: "var(--button-inverted)",
  accentForeground: "var(--contrast-fg-primary)",
};

let sentry: Promise<SentryModule | null> = Promise.resolve(null);
let enabled = false;

/**
 * Starts Sentry for the dashboard when `VITE_SENTRY_DSN` is set. Without it
 * the SDK is never downloaded, so self-hosted builds are unaffected.
 */
export function startErrorTracking(
  dsn: string | undefined = import.meta.env.VITE_SENTRY_DSN,
  pathname: string = window.location.pathname,
  isImpersonating: boolean = impersonating(),
): void {
  enabled = canReport(dsn, pathname, isImpersonating);
  sentry = enabled
    ? import("@sentry/react")
        .then((Sentry) => {
          Sentry.init({
            dsn,
            // Built apps send through the app worker (worker/sentry-tunnel.ts):
            // tracking protection and ad blockers drop *.ingest.sentry.io.
            // `pnpm dev` serves no worker, so dev keeps the direct DSN.
            tunnel: import.meta.env.PROD ? "/api/diagnostics" : undefined,
            environment: import.meta.env.VITE_SENTRY_ENVIRONMENT,
            ignoreErrors: IGNORED_ERRORS,
            integrations: [
              Sentry.feedbackIntegration({
                autoInject: false,
                showName: false,
                showEmail: false,
                showBranding: false,
                themeLight: THEME,
                themeDark: THEME,
              }),
            ],
          });
          return Sentry;
        })
        // A blocked chunk or a failed init turns error tracking off quietly:
        // the menu item hides and every call becomes a no-op.
        .catch((): null => {
          enabled = false;
          return null;
        })
    : Promise.resolve(null);
}

/** Whether the "Report a bug" menu item has a form to open. */
export function bugReportAvailable(): boolean {
  return enabled;
}

export async function openBugReport(labels: BugReportLabels): Promise<void> {
  const feedback = (await sentry)?.getFeedback();
  if (!feedback) return;
  // Sentry fires one or the other. Removing the form also releases the scroll
  // lock it puts on the page.
  const form = await feedback.createForm({
    ...labels,
    onFormSubmitted: () => form.removeFromDom(),
    onFormClose: () => form.removeFromDom(),
  });

  form.appendToDom();
  form.open();
}

export async function identifyForErrorTracking(
  user: ErrorTrackingUser | undefined,
): Promise<void> {
  (await sentry)?.setUser(
    user ? { id: user.id, email: user.email, username: user.name } : null,
  );
}

export async function tagWorkspaceForErrorTracking(
  slug: string | undefined,
): Promise<void> {
  (await sentry)?.setTag("workspace", slug);
}
