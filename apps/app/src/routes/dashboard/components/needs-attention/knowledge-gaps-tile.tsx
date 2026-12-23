import { useKnowledgeGaps } from "@/hooks/api/knowledge-gaps";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Text } from "@medusajs/ui";
import { IconBook2 } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { AttentionTile } from "./attention-tile";

/** "Thiếu kiến thức": the most asked question the bot could not answer, and
 * how many more wait behind it. */
export const KnowledgeGapsTile: FC<{ count: number; className?: string }> = ({
  count,
  className,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { data: gaps = [] } = useKnowledgeGaps();
  const first = gaps[0];

  return (
    <AttentionTile
      icon={IconBook2}
      tone="blue"
      title={t("dashboard.needsAttention.knowledgeGaps.title")}
      count={count}
      action={{
        label: t("dashboard.needsAttention.knowledgeGaps.action"),
        to: `/${workspaceSlug}/${ROUTES.Dashboard}/${ROUTES.KnowledgeGaps}`,
      }}
      className={className}
    >
      <Text size="small" className="text-ui-fg-subtle line-clamp-2">
        {first ? (
          <>
            <span className="text-ui-fg-base">
              {t("dashboard.needsAttention.knowledgeGaps.first", {
                question: first.question,
              })}
            </span>
            {count > 1 &&
              ` ${t("dashboard.needsAttention.knowledgeGaps.others", {
                count: count - 1,
              })}`}
          </>
        ) : (
          t("dashboard.needsAttention.knowledgeGaps.count", { count })
        )}
      </Text>
    </AttentionTile>
  );
};
