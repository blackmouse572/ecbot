import { OPEN_BUILDER_URL } from "@/components/account-connect/kakao-open-builder";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";

const STEPS = ["channel", "bot", "approval"] as const;

const I18N_PREFIX = "accounts.kakao.needs";

/**
 * Collapsible list of what the owner needs on Kakao's side before the channel
 * can answer, in the same shape as the Telegram bot guide.
 */
export const KakaoNeedsGuide: FC = () => {
  const { t } = useTranslation();

  return (
    <details>
      <summary className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover cursor-pointer txt-compact-xsmall-plus">
        {t(`${I18N_PREFIX}.title`)}
      </summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {STEPS.map((step) => (
          <li key={step} className="txt-compact-xsmall text-ui-fg-subtle">
            <Trans
              i18nKey={`${I18N_PREFIX}.steps.${step}`}
              components={{
                builder: (
                  <a
                    href={OPEN_BUILDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover underline-offset-2 hover:underline"
                  />
                ),
              }}
            />
          </li>
        ))}
      </ol>
    </details>
  );
};
