import { usePushAsk } from "@/modules/pwa";
import { Prompt } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/**
 * Asks to notify, once. In the installed app this is a popup; in a browser tab
 * it renders nothing and the browser's own dialog does the asking.
 */
export const PushAsk: FC = () => {
  const { t } = useTranslation();
  const { popup, accept, dismiss } = usePushAsk();

  if (!popup) return null;

  return (
    <Prompt open onOpenChange={dismiss} variant="confirmation">
      {/* A gap on phones, so the screen edges do not cut its border. */}
      <Prompt.Content className="max-sm:w-[calc(100%-2rem)]">
        <Prompt.Header>
          <Prompt.Title>{t("pushAsk.title")}</Prompt.Title>
          <Prompt.Description>{t("pushAsk.description")}</Prompt.Description>
        </Prompt.Header>
        <Prompt.Footer>
          <Prompt.Cancel type="button">{t("pushAsk.later")}</Prompt.Cancel>
          <Prompt.Action type="button" onClick={accept}>
            {t("pushAsk.accept")}
          </Prompt.Action>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  );
};
