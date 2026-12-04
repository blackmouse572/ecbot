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
 * preview is anonymous: neither reports to our Sentry.
 */
const NEVER_REPORT = [/^\/widget(\/|$)/, /^\/preview(\/|$)/];

export function canReport(dsn: string | undefined, pathname: string): boolean {
  return Boolean(dsn) && !NEVER_REPORT.some((re) => re.test(pathname));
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
  border: "1px solid var(--border-base)",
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
): void {
  enabled = canReport(dsn, pathname);
  sentry = enabled
    ? import("@sentry/react").then((Sentry) => {
        Sentry.init({
          dsn,
          environment: import.meta.env.VITE_SENTRY_ENVIRONMENT,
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
    : Promise.resolve(null);
}

/** Whether the "Report a bug" menu item has a form to open. */
export function bugReportAvailable(): boolean {
  return enabled;
}

export async function openBugReport(labels: BugReportLabels): Promise<void> {
  const feedback = (await sentry)?.getFeedback();
  if (!feedback) return;
  const form = await feedback.createForm({
    ...labels,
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
