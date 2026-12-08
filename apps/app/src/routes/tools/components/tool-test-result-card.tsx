import type { ToolTestResult } from "@/hooks/api/tools";
import { TOOL_RUN_STATUS } from "@/components/tool-runs/tool-run-status";
import { toolRunSeconds } from "@/components/tool-runs/tool-run-text";
import { valueCode } from "@/utils/value-code";
import { Container, Heading, StatusBadge, Text } from "@medusajs/ui";
import { CodeView } from "@repo/ui/components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** What the last test run returned, beside the boxes that sent it. */
export const ToolTestResultCard: FC<{ result: ToolTestResult | null }> = ({
  result,
}) => {
  const { t, i18n } = useTranslation();

  return (
    <Container className="divide-y p-0" data-testid="tool-test-result">
      <div className="flex min-h-12 items-center justify-between gap-x-3 px-4 py-2">
        <Heading level="h3">{t("tools.test.resultTitle")}</Heading>
        {result && (
          <div className="flex items-center gap-x-2">
            <StatusBadge color={TOOL_RUN_STATUS[result.status].color}>
              {t(TOOL_RUN_STATUS[result.status].label)}
            </StatusBadge>
            <Text size="xsmall" className="text-ui-fg-muted">
              {t("tools.test.result.seconds", {
                seconds: toolRunSeconds(result.durationMs, i18n.language),
              })}
            </Text>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-y-3 p-4">
        {!result && (
          <Text size="small" className="text-ui-fg-muted">
            {t("tools.test.resultEmpty")}
          </Text>
        )}
        {result?.result !== undefined && (
          <CodeView
            {...valueCode(result.result)}
            className="max-h-[50vh] overflow-auto"
          />
        )}
        {result?.errorMessage && (
          <CodeView
            code={result.errorMessage}
            lang="plaintext"
            className="text-ui-fg-error max-h-[50vh] overflow-auto"
          />
        )}
      </div>
    </Container>
  );
};
