import { Dither } from "@/components/common/dither/dither";
import { localizeIngestError } from "@/routes/knowledge-base/utils/localize-ingest-error";
import { ExclamationCircle } from "@medusajs/icons";
import { Badge, Text } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { KnowledgeItemTypeIcon } from "../knowledge-base-list-table/knowledge-item-type-icon";
import { KnowledgeItemRetryButton } from "./knowledge-item-retry-button";

type Props = {
  knowledgeBaseId: string;
  /** The first failed items, newest first. */
  items: KnowledgeItemResponseDto[];
  /** Every failed item, across pages. */
  count: number;
};

/**
 * Cần bạn xử lý (Doop 08a): the items the agent couldn't learn, each with the
 * reason in words and Xử lý lại, over a red dither. Nothing when all learned.
 */
export const KnowledgeAttentionCard: FC<Props> = ({
  knowledgeBaseId,
  items,
  count,
}) => {
  const { t } = useTranslation();

  if (count === 0) return null;

  return (
    <section className="bg-ui-bg-base shadow-elevation-card-rest relative isolate flex flex-col gap-y-3 rounded-lg px-4 pb-4 pt-4">
      <Dither
        tone="red"
        cy="100%"
        rx={280}
        ry={110}
        className="max-sm:hidden"
      />
      <Dither tone="red" cy="100%" rx={150} ry={44} className="sm:hidden" />
      <div className="flex items-center gap-x-2">
        <ExclamationCircle className="text-ui-tag-red-icon" />
        <Text size="small" weight="plus">
          {t("knowledgeBase.overview.attention")}
        </Text>
        <Badge size="2xsmall" color="red" rounded="full">
          {count}
        </Badge>
      </div>
      <ul className="flex flex-col gap-y-3">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-y-2">
            <div className="flex items-start gap-x-2.5">
              <span className="bg-ui-bg-subtle shadow-borders-base grid size-8 shrink-0 place-items-center rounded-lg">
                <KnowledgeItemTypeIcon
                  type={item.type}
                  mime={item.attachment?.mime}
                />
              </span>
              <div className="min-w-0">
                <Link
                  to={`${knowledgeBaseId}/item/${item.id}`}
                  className="txt-compact-small-plus block truncate hover:underline"
                >
                  {item.title}
                </Link>
                {item.errorMessage && (
                  <Text size="xsmall" className="text-ui-fg-error line-clamp-2">
                    {localizeIngestError(item.errorMessage, t)}
                  </Text>
                )}
              </div>
            </div>
            <div className="pl-[42px]">
              <KnowledgeItemRetryButton item={{ ...item, knowledgeBaseId }} />
            </div>
          </li>
        ))}
      </ul>
      {count > items.length && (
        <Link
          to={{ search: "?status=FAILED" }}
          className="txt-compact-small-plus text-ui-fg-interactive hover:text-ui-fg-interactive-hover self-start"
        >
          {t("knowledgeBase.overview.seeAll")}
        </Link>
      )}
    </section>
  );
};
