import { usePushPublicKey } from "@/hooks/api/notifications";
import { useImpersonation } from "@/modules/impersonation/hooks";
import { toast } from "@medusajs/ui";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { readPushChoice, writePushChoice } from "./push-ask-store";
import { getPushSupport, isStandalone } from "./push-support";
import { getBrowserPushSubscription } from "./service-worker";
import { turnOnPush } from "./use-push-notifications";

/**
 * Asks to notify, once per browser. A browser tab opens its own dialog on the
 * first click (Safari and Firefox only allow it from one). The installed app
 * shows our popup first (`popup`). Where permission is already granted, such
 * as after signing out and back in, push is turned on without asking.
 */
export function usePushAsk() {
  const { t } = useTranslation();
  const { publicKey } = usePushPublicKey();
  const impersonating = !!useImpersonation();
  const [answered, setAnswered] = useState(() => readPushChoice() !== null);
  // Never while impersonating: the device stays with the operator.
  const ready = !!publicKey && !impersonating && getPushSupport() === "ready";
  const unasked = ready && !answered && Notification.permission === "default";
  const popup = unasked && isStandalone();

  const ask = useCallback(() => {
    if (!publicKey) return;
    writePushChoice("asked");
    setAnswered(true);
    turnOnPush(publicKey)
      .then((on) => {
        if (on) toast.success(t("pushAsk.success"));
      })
      .catch(() => toast.error(t("preferences.notifications.pushFailed")));
  }, [publicKey, t]);

  const dismiss = () => {
    writePushChoice("asked");
    setAnswered(true);
  };

  useEffect(() => {
    if (!unasked || popup) return;
    const options = { capture: true, once: true };
    document.addEventListener("click", ask, options);
    return () => document.removeEventListener("click", ask, options);
  }, [unasked, popup, ask]);

  useEffect(() => {
    if (!ready || Notification.permission !== "granted") return;
    if (readPushChoice() === "off") return;
    getBrowserPushSubscription()
      .then(async (subscription) => {
        if (!subscription) await turnOnPush(publicKey);
      })
      .catch(() => undefined);
  }, [ready, publicKey]);

  return { popup, accept: ask, dismiss };
}
