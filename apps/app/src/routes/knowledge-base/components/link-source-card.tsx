import { Badge, StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { KB_LINK_PROVIDERS, type KbLinkProvider } from "../constants";
import type { LinkPart } from "../utils/link-source";
import { LinkSourceLogo } from "./link-source-logo";
import { linkSourceMeta } from "./link-source-meta";

type Props = {
  provider: KbLinkProvider;
  title?: string | null;
  parts?: LinkPart[];
  rows?: number;
  words?: number;
  /** Still reading the file: a spinner on the logo and Đang đọc. */
  reading?: boolean;
};

/**
 * A pasted shared file under the link field (Doop G1, G2): its app logo, its
 * name, what it holds and each tab with its rows, laid out like a toolkit
 * card.
 */
export const LinkSourceCard: FC<Props> = ({
  provider,
  title,
  parts = [],
  rows,
  words,
  reading,
}) => {
  const { t, i18n } = useTranslation();

  return (
    <div
      data-testid="link-source-card"
      className="bg-ui-bg-field animate-reveal flex flex-col gap-y-3 rounded-lg border p-4"
    >
      <div className="flex items-center gap-x-3">
        <LinkSourceLogo
          provider={provider}
          badge={reading ? "reading" : undefined}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <Text size="small" weight="plus" className="truncate">
            {reading ? t("knowledge_item.link.reading") : title}
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle truncate">
            {reading
              ? KB_LINK_PROVIDERS[provider].name
              : `${linkSourceMeta({ provider, parts, rows, words }, t, i18n.language)} · ${t("knowledge_item.link.weekly")}`}
          </Text>
        </div>
        <StatusBadge color={reading ? "blue" : "green"} className="shrink-0">
          {reading
            ? t("knowledge_item.link.statusReading")
            : t("knowledge_item.link.statusReadable")}
        </StatusBadge>
      </div>
      {!reading && parts.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {parts.map((part) => (
            <Badge key={part.name} size="2xsmall" color="grey">
              {part.name} · {part.rows.toLocaleString(i18n.language)}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};
