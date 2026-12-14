import { ArrowRightMini } from "@medusajs/icons";
import { Badge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useDate } from "@/hooks/use-date";
import type { ChangelogEntry } from "./types";

const KIND_COLOR = { new: "blue", improved: "grey", fixed: "green" } as const;

interface ChangelogEntryRowProps {
  entry: ChangelogEntry;
  unread: boolean;
  /** The workspace a link opens in; no link without one. */
  workspaceSlug?: string;
  /** Closes the dialog when the entry's link is followed. */
  onNavigate: () => void;
}

/** One update: optional cover, kind and date, title, a line or two, and an optional link. */
export const ChangelogEntryRow: FC<ChangelogEntryRowProps> = ({
  entry,
  unread,
  workspaceSlug,
  onNavigate,
}) => {
  const { t, i18n } = useTranslation();
  const { getFullDate } = useDate();
  const text = entry.text[i18n.language === "vi" ? "vi" : "en"];

  return (
    <li className="border-ui-border-base flex flex-col gap-y-1.5 border-t py-4 first:border-t-0">
      {entry.cover && (
        // Decorative: the title right below says what it shows.
        <img
          src={entry.cover}
          alt=""
          loading="lazy"
          className="border-ui-border-base mb-1.5 aspect-[2/1] w-full rounded-lg border object-cover"
        />
      )}
      <div className="text-ui-fg-muted flex items-center gap-x-2">
        <Badge size="2xsmall" color={KIND_COLOR[entry.kind]}>
          {t(`changelog.kinds.${entry.kind}`)}
        </Badge>
        <Text size="xsmall" leading="compact">
          {/* Local midnight, so the day reads as written in every time zone. */}
          {getFullDate(`${entry.date}T00:00:00`)}
        </Text>
        {unread && (
          <span
            role="img"
            aria-label={t("changelog.unread")}
            className="bg-ui-fg-interactive ml-auto size-1.5 rounded-full"
          />
        )}
      </div>
      <Text size="base" weight="plus" leading="compact">
        {text.title}
      </Text>
      <Text size="small" className="text-ui-fg-subtle whitespace-pre-line">
        {text.body}
      </Text>
      {entry.route && workspaceSlug && (
        <Link
          to={`/${workspaceSlug}/${entry.route}`}
          onClick={onNavigate}
          className="text-ui-fg-interactive txt-compact-small-plus inline-flex items-center gap-x-1 self-start hover:underline"
        >
          {text.link}
          <ArrowRightMini />
        </Link>
      )}
    </li>
  );
};
