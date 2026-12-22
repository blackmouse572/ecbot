import type { FC } from "react";
import { Trans } from "react-i18next";
import { OPEN_BUILDER_URL } from "./kakao-open-builder";

const STEPS = ["connect", "aiChatbot", "skill", "fallback", "deploy"] as const;

/**
 * Where the skill URL goes in Kakao i Open Builder, shown after the channel is
 * created and again on its detail page. Menu names keep their Korean label,
 * since Open Builder has no Vietnamese or English interface.
 */
export const KakaoOpenBuilderSteps: FC = () => (
  <ol className="text-ui-fg-base txt-small flex list-decimal flex-col gap-1.5 pl-5">
    {STEPS.map((step) => (
      <li key={step}>
        <Trans
          i18nKey={`accounts.kakao.steps.${step}`}
          components={{
            b: <span className="font-medium" />,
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
);
