import { usePausedConversationsCount } from "@/hooks/api/conversations";
import { useNavCounts } from "@/hooks/api/nav-counts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Button, Container, Heading, Text, clx } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import {
  IconBook2,
  IconMessageCircleUser,
  IconTag,
  type Icon,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

interface Tile {
  key: "waiting" | "priceAsks" | "knowledgeGaps";
  count: number;
  to: string;
  icon: Icon;
  tone: string;
}

/**
 * "Cần bạn xử lý": one tile per kind of work waiting for the owner, each
 * with its count and one button. Tiles with no work, or work the member
 * cannot do, are left out; the section hides when none is left.
 */
export const NeedsAttention: FC = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const ability = useAbility();
  const waiting = usePausedConversationsCount();
  const { recentPriceAsks, knowledgeGaps } = useNavCounts();

  const candidates: (Tile | false)[] = [
    ability.can("read", "CONVERSATION") && {
      key: "waiting",
      count: waiting,
      // Hội thoại with its "Chờ bạn" filter on (conversation-list-filters).
      to: `/${workspaceSlug}/${ROUTES.Conversations}?conv_waiting=1`,
      icon: IconMessageCircleUser,
      tone: "bg-ui-tag-orange-bg text-ui-tag-orange-icon",
    },
    ability.can("read", "CUSTOMER") && {
      key: "priceAsks",
      count: recentPriceAsks,
      to: `/${workspaceSlug}/${ROUTES.Customers}?stage=ASKED_PRICE`,
      icon: IconTag,
      tone: "bg-ui-tag-purple-bg text-ui-tag-purple-icon",
    },
    // Same gate as the Kiến thức sidebar entry: answering creates or edits the
    // agent's FAQ item, which needs the full knowledge permission set.
    ability.can("manage", "KNOWLEDGE_BASE") && {
      key: "knowledgeGaps",
      count: knowledgeGaps,
      to: `/${workspaceSlug}/${ROUTES.Dashboard}/${ROUTES.KnowledgeGaps}`,
      icon: IconBook2,
      tone: "bg-ui-tag-blue-bg text-ui-tag-blue-icon",
    },
  ];

  const tiles = candidates.filter(
    (tile): tile is Tile => !!tile && tile.count > 0,
  );

  if (tiles.length === 0) return null;

  return (
    <Container className="p-0">
      <div className="flex items-center justify-between px-4 py-3">
        <Heading level="h2">{t("dashboard.needsAttention.title")}</Heading>
        <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
          {t("dashboard.needsAttention.tasks", { count: tiles.length })}
        </Text>
      </div>
      <div className="grid grid-cols-1 border-t md:grid-cols-3">
        {tiles.map(({ key, count, to, icon: TileIcon, tone }) => (
          <div
            key={key}
            className="flex flex-col items-start gap-y-1.5 border-b px-4 py-3 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0"
          >
            <div className="flex items-center gap-x-2">
              <span
                className={clx(
                  "flex size-6 shrink-0 items-center justify-center rounded-md",
                  tone,
                )}
              >
                <TileIcon size={16} stroke={1.5} aria-hidden />
              </span>
              <Text size="small" weight="plus">
                {t(`dashboard.needsAttention.${key}.title`)}
              </Text>
            </div>
            <Text size="xsmall" className="text-ui-fg-subtle mb-1 tabular-nums">
              {t(`dashboard.needsAttention.${key}.count`, { count })}
            </Text>
            <Button size="small" variant="secondary" asChild>
              <Link to={to}>{t(`dashboard.needsAttention.${key}.action`)}</Link>
            </Button>
          </div>
        ))}
      </div>
    </Container>
  );
};
