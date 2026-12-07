import { Heading, Text } from "@medusajs/ui";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { HttpToolStep } from "./http-tool-form";

type Props = { step: HttpToolStep; method: string; url: string };

/** Each create step opens with its title and one sentence. */
export const HttpToolStepHeading: FC<Props> = ({ step, method, url }) => {
  const { t } = useTranslation();
  let host = url;
  try {
    const parsed = new URL(url);
    // decodeURI keeps placeholders like {code} as the user typed them.
    host = decodeURI(`${parsed.host}${parsed.pathname}`);
  } catch {
    // Not a full URL yet: show what was typed.
  }

  return (
    <div className="flex flex-col gap-y-1">
      <Heading>{t(`tools.steps.${step}.title`)}</Heading>
      <Text size="small" className="text-ui-fg-subtle">
        {step === "params" && url ? (
          <Trans
            i18nKey="tools.steps.params.descriptionWithUrl"
            values={{ request: `${method} ${host}` }}
            components={{ code: <code className="font-mono text-xs" /> }}
          />
        ) : (
          t(`tools.steps.${step}.description`)
        )}
      </Text>
    </div>
  );
};
