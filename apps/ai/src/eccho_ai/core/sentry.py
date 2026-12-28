import logging
import time

import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration
from sentry_sdk.utils import BadDsn, Dsn

from eccho_ai.core.variables import AppVars

logger = logging.getLogger(__name__)

# A dead or overloaded model fails on every call: one event per model in this
# window says so without flooding Sentry or using up the error quota.
MODEL_FAILURE_REPORT_INTERVAL_SECONDS = 600.0
_LAST_REPORTED: dict[str, float] = {}


def init_sentry(**options) -> bool:
    """Start Sentry when SENTRY_DSN is set (#87). Returns whether it started.

    Logs never reach Sentry, not even as breadcrumbs: the request log
    carries a preview of the customer's chat. Errors arrive through explicit
    `sentry_sdk.capture_exception` calls and unhandled exceptions (including
    an `HTTPException` with a 5xx status), so a 4xx or an expected retry
    logged at error level opens no issue.

    A blank or malformed DSN (e.g. a bad Secret Manager value) is skipped with
    a warning: error tracking must never stop the service from booting.
    """
    dsn = AppVars.SENTRY_DSN.strip()
    if not dsn:
        return False
    try:
        Dsn(dsn)
    except BadDsn as exc:
        logger.warning("SENTRY_DSN is not a valid Sentry DSN (%s); Sentry is off", exc)
        return False

    sentry_sdk.init(
        dsn=dsn,
        environment=AppVars.ENV,
        # Chat requests carry customer messages: no request bodies, headers or
        # IPs (send_default_pii) and no log breadcrumbs (level=None below).
        send_default_pii=False,
        traces_sample_rate=0.0,
        integrations=[LoggingIntegration(level=None, event_level=None)],
        **options,
    )
    # One Sentry project serves api and ai; filter by this tag.
    sentry_sdk.set_tag("service", "ai")
    return True


def report_model_failure(exc: BaseException, model: str) -> None:
    """Report a model call whose failure is swallowed (the classifier,
    guardrail, extraction, vision), at most once per model per interval."""
    now = time.monotonic()
    last = _LAST_REPORTED.get(model)
    if last is not None and now - last < MODEL_FAILURE_REPORT_INTERVAL_SECONDS:
        return
    _LAST_REPORTED[model] = now
    with sentry_sdk.new_scope() as scope:
        scope.set_tag("model", model)
        scope.fingerprint = ["model-failure", model]
        sentry_sdk.capture_exception(exc)


_FALLBACKS_REPORTED: set[tuple[str, str]] = set()


def report_ai_fallback(feature: str, reason: str) -> None:
    """One Sentry event per process when a feature runs on its fallback or
    is off because no AI provider can do it (ADR 0028)."""
    if (feature, reason) in _FALLBACKS_REPORTED:
        return
    _FALLBACKS_REPORTED.add((feature, reason))
    with sentry_sdk.new_scope() as scope:
        scope.set_tag("ai_feature", feature)
        scope.fingerprint = ["ai-fallback", feature, reason]
        sentry_sdk.capture_message(f"AI feature {feature} on fallback: {reason}", level="warning")
