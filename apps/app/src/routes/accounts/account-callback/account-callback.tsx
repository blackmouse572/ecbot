import { sendOAuthResult } from "@/libs/oauth-result";
import { LogoBoxSpinner } from "@repo/ui/common-components";
import { Text } from "@medusajs/ui";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

const CLOSE_DELAY_MS = 1000;

/** A window the browser refuses to close (a normal tab) is still open by now. */
const STILL_OPEN_MS = 1500;

export function AccountCallback() {
  const location = useLocation();
  const { t } = useTranslation();
  const [stillOpen, setStillOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get("code");
    const error = params.get("error");
    const state = params.get("state");

    if (code) {
      sendOAuthResult({ type: "oauth-success", payload: { code, state } });
    } else if (error) {
      sendOAuthResult({ type: "oauth-error", payload: { error, state } });
    }

    const close = setTimeout(() => window.close(), CLOSE_DELAY_MS);
    const done = setTimeout(() => setStillOpen(true), STILL_OPEN_MS);

    return () => {
      clearTimeout(close);
      clearTimeout(done);
    };
  }, [location.search]);

  if (stillOpen) {
    return (
      <div className="flex h-dvh items-center justify-center p-6">
        <Text className="text-ui-fg-subtle text-center">
          {t("accounts.link.callbackDone")}
        </Text>
      </div>
    );
  }

  return <LogoBoxSpinner />;
}
