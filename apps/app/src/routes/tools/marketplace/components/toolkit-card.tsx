import { Badge, clx, Heading, StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Link } from "react-router-dom";
import { ToolLogo } from "../../components/tool-logo";

export type ToolkitCardData = {
  slug: string;
  name: string;
  description?: string;
  categories?: { id: string; name: string }[];
  logo?: string;
};

interface ToolkitCardProps {
  toolkit: ToolkitCardData;
  to: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  /** The workspace already has this app, so a second install isn't needed. */
  installed?: boolean;
  /** On a phone, a small tile: logo, name and Đã cài only. */
  compact?: boolean;
}

export const ToolkitCard: FC<ToolkitCardProps> = ({
  toolkit,
  to,
  onClick,
  installed,
  compact,
}) => {
  const { t } = useTranslation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { name, description, categories, logo } = toolkit;
  const badge = installed && (
    <StatusBadge color="green" className="shrink-0">
      {t("tools.marketplace.installed")}
    </StatusBadge>
  );

  if (compact && isPhone) {
    return (
      <Link
        to={to}
        onClick={onClick}
        className="bg-ui-bg-base shadow-elevation-card-rest focus-visible:shadow-borders-focus flex min-w-0 items-center gap-x-2 rounded-lg p-2.5 outline-none"
      >
        <ToolLogo name={name} logo={logo} size="xsmall" />
        <span className="flex min-w-0 flex-1 flex-col items-start gap-y-0.5">
          <span className="txt-compact-small-plus max-w-full truncate">
            {name}
          </span>
          {badge}
        </span>
      </Link>
    );
  }

  return (
    <Link
      to={to}
      onClick={onClick}
      className="flex flex-col items-start gap-y-3 rounded-lg border bg-ui-bg-field p-4 text-left transition-[shadow,background] hover:shadow-sm hover:bg-ui-bg-base-hover focus:outline-none focus:ring-2 focus:ring-ui-border-interactive"
    >
      <div className="flex w-full items-center gap-x-3">
        <ToolLogo name={name} logo={logo} size="large" />
        <Heading level="h3" className="truncate flex-1">
          {name}
        </Heading>
        {badge}
      </div>
      {description ? (
        <Text
          size="small"
          className={clx(
            "text-ui-fg-subtle",
            compact ? "line-clamp-2" : "line-clamp-3",
          )}
        >
          {description}
        </Text>
      ) : null}
      {categories && categories.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {categories.slice(0, 3).map((cat) => (
            <Badge key={cat.id} size="2xsmall" color="grey">
              {cat.name}
            </Badge>
          ))}
        </div>
      ) : null}
    </Link>
  );
};
