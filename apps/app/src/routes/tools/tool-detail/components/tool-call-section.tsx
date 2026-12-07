import { ChevronDownMini } from "@medusajs/icons";
import { clx, Container, Heading, Text } from "@medusajs/ui";
import type { ToolResponseDto } from "@repo/client";
import { SectionRow } from "@repo/ui/common-components";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { HTTP_TOOL_DEFAULTS } from "../../constants";

type Props = { item: ToolResponseDto };

type InputSchema = {
  properties?: Record<string, unknown>;
  required?: string[];
};

/**
 * How an HTTP tool is called, in words: the address, what the bot asks the
 * customer for, and the timing. Headers and auth fold away under Nâng cao.
 */
export const ToolCallSection: FC<Props> = ({ item }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const schema = (item.httpInputSchema ?? {}) as InputSchema;
  const params = Object.keys(schema.properties ?? {}).map((name) =>
    schema.required?.includes(name)
      ? t("tools.details.call.required", { name })
      : name,
  );
  const seconds = Math.round(
    (item.timeoutMs ?? HTTP_TOOL_DEFAULTS.timeoutMs) / 1000,
  );
  const retries = item.maxRetries ?? HTTP_TOOL_DEFAULTS.maxRetries;
  const headers = Object.keys(item.httpHeaders ?? {});
  const authType = (item.httpAuth?.type as string | undefined) ?? "none";

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("tools.details.call.title")}</Heading>
      </div>
      <SectionRow
        title={t("tools.details.call.address")}
        value={
          <span className="font-mono text-xs break-all">
            {item.httpMethod} {item.httpUrl}
          </span>
        }
      />
      <SectionRow
        title={t("tools.details.call.params")}
        value={
          params.length ? params.join(", ") : t("tools.details.call.noParams")
        }
      />
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="hover:bg-ui-bg-base-hover flex w-full items-center justify-between gap-x-4 px-6 py-4 text-left outline-none focus-visible:bg-ui-bg-base-hover"
      >
        <Text size="small" weight="plus" className="text-ui-fg-subtle">
          {t("tools.details.call.advanced")}
        </Text>
        <span className="flex items-center gap-x-1">
          <Text size="small">
            {t("tools.details.call.advancedSummary", { seconds, retries })}
          </Text>
          <ChevronDownMini
            className={clx(
              "text-ui-fg-muted transition-transform",
              open && "rotate-180",
            )}
          />
        </span>
      </button>
      {open && (
        <>
          <SectionRow
            title={t("tools.details.call.headers")}
            value={headers.length ? headers.join(", ") : "-"}
          />
          <SectionRow
            title={t("tools.details.call.auth")}
            value={t(`tools.form.authTypeOptions.${authType}`, {
              defaultValue: authType,
            })}
          />
        </>
      )}
    </Container>
  );
};
