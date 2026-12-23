import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Badge, Container, Heading, Text, clx } from "@medusajs/ui";
import { IconReceipt, IconTag } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useAttentionTiles } from "../../hooks/use-attention-tiles";
import type { AttentionKey } from "../../types";
import { AttentionTile } from "./attention-tile";
import { BrokenConnectionsTile } from "./broken-connections-tile";
import { KnowledgeGapsTile } from "./knowledge-gaps-tile";
import { WaitingTile } from "./waiting-tile";

/**
 * "Cần bạn xử lý": one tile per kind of work waiting for the owner, each
 * with its count and the button to go do it. Hidden when nothing is left.
 */
export const NeedsAttention: FC = () => {
  const { t } = useTranslation();
  const { tiles } = useAttentionTiles();

  if (tiles.length === 0) return null;

  return (
    <Container className="overflow-hidden p-0">
      <div className="flex items-center gap-x-2 px-4 py-3">
        <Heading level="h2">{t("dashboard.needsAttention.title")}</Heading>
        <Badge size="2xsmall" rounded="full" className="tabular-nums">
          <span aria-hidden>{tiles.length}</span>
          <span className="sr-only">
            {t("dashboard.needsAttention.tasks", { count: tiles.length })}
          </span>
        </Badge>
      </div>
      <div className="bg-ui-border-base grid grid-cols-1 gap-px border-t md:grid-cols-2">
        {tiles.map(({ key, count }, index) => (
          <Tile
            key={key}
            kind={key}
            count={count}
            // An odd tile out spans the row, so no empty cell shows.
            className={clx(
              tiles.length % 2 === 1 &&
                index === tiles.length - 1 &&
                "md:col-span-2",
            )}
          />
        ))}
      </div>
    </Container>
  );
};

type TileProps = { kind: AttentionKey; count: number; className?: string };

const Tile: FC<TileProps> = ({ kind, count, className }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  switch (kind) {
    case "connections":
      return <BrokenConnectionsTile count={count} className={className} />;
    case "waiting":
      return <WaitingTile count={count} className={className} />;
    case "knowledgeGaps":
      return <KnowledgeGapsTile count={count} className={className} />;
    case "orders":
      return (
        <AttentionTile
          icon={IconReceipt}
          tone="green"
          title={t("dashboard.needsAttention.orders.title")}
          count={count}
          action={{
            label: t("dashboard.needsAttention.orders.action"),
            to: `/${workspaceSlug}/${ROUTES.Orders}`,
          }}
          className={className}
        >
          <Text size="small" className="text-ui-fg-subtle tabular-nums">
            {t("dashboard.needsAttention.orders.count", { count })}
          </Text>
        </AttentionTile>
      );
    case "priceAsks":
      return (
        <AttentionTile
          icon={IconTag}
          tone="purple"
          title={t("dashboard.needsAttention.priceAsks.title")}
          count={count}
          action={{
            label: t("dashboard.needsAttention.priceAsks.action"),
            to: `/${workspaceSlug}/${ROUTES.Customers}?stage=ASKED_PRICE`,
          }}
          className={className}
        >
          <Text size="small" className="text-ui-fg-subtle tabular-nums">
            {t("dashboard.needsAttention.priceAsks.count", { count })}
          </Text>
        </AttentionTile>
      );
  }
};
