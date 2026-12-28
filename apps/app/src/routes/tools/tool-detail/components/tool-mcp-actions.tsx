import { Badge, Button, Input, Text, clx } from "@medusajs/ui";
import { NoRecords } from "@repo/ui/common-components";
import { IconFunctionFilled } from "@tabler/icons-react";
import { useLayoutEffect, useRef, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import type { McpAction } from "../../mcp-actions";

/** A toolkit can list 50 actions and more: the card opens on the first few. */
const SHOWN = 10;

const ActionRow: FC<{ action: McpAction; revealed: boolean }> = ({
  action,
  revealed,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const description = action.description ?? "";
  const textRef = useRef<HTMLParagraphElement>(null);
  // Whether three lines hide some of it, which depends on the card's width.
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || open) return;
    const measure = () => setClipped(el.scrollHeight > el.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [description, open]);

  return (
    <li
      className={clx(
        "grid grid-cols-1 gap-y-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-x-4",
        revealed && "animate-reveal",
      )}
    >
      <Text size="small" weight="plus" className="wrap-anywhere">
        {action.name}
        {action.destructive && (
          <Badge size="2xsmall" color="red" className="ml-1.5">
            {t("tools.destructiveAction")}
          </Badge>
        )}
      </Text>
      <div className="min-w-0">
        <Text
          ref={textRef}
          size="small"
          className={clx(
            "text-ui-fg-subtle wrap-anywhere",
            !open && "line-clamp-3",
          )}
        >
          {description}
        </Text>
        {(clipped || open) && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="text-ui-fg-interactive txt-compact-small-plus focus-visible:shadow-borders-focus rounded-sm outline-none"
          >
            {t(
              open
                ? "tools.details.fields.actionLess"
                : "tools.details.fields.actionMore",
            )}
          </button>
        )}
      </div>
    </li>
  );
};

export const ToolMcpActions: FC<{ actions: McpAction[] }> = ({ actions }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? actions.filter((a) =>
        `${a.name} ${a.description ?? ""}`.toLowerCase().includes(needle),
      )
    : actions;
  const shown = all ? matches : matches.slice(0, SHOWN);

  return (
    <div className="flex flex-col gap-3 px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text weight="plus" size="small">
          <IconFunctionFilled className="text-ui-fg-muted mr-1 inline-block size-4" />
          {t("tools.details.fields.discoveredActions")}
          {actions.length > 0 && (
            <span className="text-ui-fg-muted ml-1.5 tabular-nums">
              {actions.length}
            </span>
          )}
        </Text>
        {actions.length > SHOWN && (
          <Input
            type="search"
            size="small"
            className="w-full sm:w-60"
            aria-label={t("tools.details.fields.actionSearch")}
            placeholder={t("tools.details.fields.actionSearch")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </div>
      {actions.length === 0 ? (
        <NoRecords
          size="small"
          title={t("tools.details.fields.discoveredActionsEmpty")}
          message={t("tools.details.fields.discoveredActionsEmptyHint")}
          icon={<IconFunctionFilled />}
        />
      ) : matches.length === 0 ? (
        <Text size="small" className="text-ui-fg-muted">
          {t("tools.details.fields.actionNoMatch")}
        </Text>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((action, index) => (
            <ActionRow
              key={action.name}
              action={action}
              revealed={all && index >= SHOWN}
            />
          ))}
        </ul>
      )}
      {!all && matches.length > SHOWN && (
        <div>
          <Button
            size="small"
            variant="transparent"
            className="text-ui-fg-interactive"
            onClick={() => setAll(true)}
          >
            {t("tools.details.fields.actionsShowAll", {
              count: matches.length,
            })}
          </Button>
        </div>
      )}
    </div>
  );
};
