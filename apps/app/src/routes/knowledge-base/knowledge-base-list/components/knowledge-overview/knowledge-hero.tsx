import { Dither } from "@/components/common/dither/dither";
import { KB_STATUS_CONFIG } from "@/routes/knowledge-base/constants";
import { Heading, Skeleton, Text, clx } from "@medusajs/ui";
import {
  IconFileText,
  IconLink,
  IconPhoto,
  IconTextPlus,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { KnowledgeCounts } from "./use-knowledge-counts";

type Props = {
  knowledgeBaseId: string;
  counts: KnowledgeCounts;
  /** The counts are on their way: zeros that don't mean empty yet. */
  isLoading?: boolean;
};

/** One tile per item type; each opens the add form on that type. */
const TILES = [
  {
    type: "FILE",
    Icon: IconFileText,
    tint: "bg-ui-tag-blue-bg text-ui-tag-blue-icon",
  },
  {
    type: "URL",
    Icon: IconLink,
    tint: "bg-ui-tag-green-bg text-ui-tag-green-icon",
  },
  {
    type: "TEXT",
    Icon: IconTextPlus,
    tint: "bg-ui-tag-purple-bg text-ui-tag-purple-icon",
  },
  {
    type: "MEDIA",
    Icon: IconPhoto,
    tint: "bg-ui-tag-orange-bg text-ui-tag-orange-icon",
  },
] as const;

/**
 * The Kiến thức header, like Hôm nay's (Doop 08a): how many items the agent
 * has learned, a bar of where the rest are, and a tile per type to add more.
 */
export const KnowledgeHero: FC<Props> = ({
  knowledgeBaseId,
  counts,
  isLoading,
}) => {
  const { t } = useTranslation();
  const { total, done, processing, failed } = counts;
  const waiting = Math.max(total - done - processing - failed, 0);

  const parts = [
    { key: "COMPLETED", count: done, bar: "bg-ui-tag-green-icon" },
    { key: "PROCESSING", count: processing, bar: "bg-ui-tag-blue-icon" },
    { key: "FAILED", count: failed, bar: "bg-ui-tag-red-icon" },
    { key: "DRAFT", count: waiting, bar: "bg-ui-tag-neutral-icon" },
  ] as const;
  const shown = parts.filter((part) => part.count > 0);

  const summary = [
    processing > 0 &&
      t("knowledgeBase.overview.processing", { count: processing }),
    failed > 0 && t("knowledgeBase.overview.failed", { count: failed }),
  ].filter(Boolean);

  return (
    <section className="bg-ui-bg-base shadow-elevation-card-rest relative isolate flex flex-col rounded-lg px-6 py-5 max-sm:px-4">
      <Dither tone="blue" rx={300} ry={120} className="max-sm:hidden" />
      <Dither tone="blue" rx={110} ry={44} className="sm:hidden" />
      {isLoading ? (
        <div className="flex flex-col gap-y-2.5 py-0.5">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-7 w-72 max-w-full" />
        </div>
      ) : (
        <>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("knowledgeBase.overview.eyebrow", { count: total })}
          </Text>
          <Heading
            level="h1"
            className="mt-1.5 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            {total > 0
              ? t("knowledgeBase.overview.learned", { done, total })
              : t("knowledgeBase.list.emptyTitle")}
          </Heading>
          {(total === 0 || summary.length > 0) && (
            <Text size="small" className="text-ui-fg-subtle mt-0.5">
              {total === 0 ? t("knowledgeBase.list.empty") : summary.join(" ")}
            </Text>
          )}
        </>
      )}
      {!isLoading && total > 0 && (
        <>
          <div className="mt-3.5 flex h-2 max-w-[420px] gap-0.5 overflow-hidden rounded">
            {shown.map((part) => (
              <i
                key={part.key}
                className={clx("block h-full", part.bar)}
                style={{ flexGrow: part.count }}
              />
            ))}
          </div>
          {shown.length > 1 && (
            <ul className="text-ui-fg-subtle txt-compact-xsmall mt-2 flex flex-wrap gap-x-3.5 gap-y-1 max-sm:hidden">
              {shown.map((part) => (
                <li key={part.key} className="flex items-center gap-x-1.5">
                  <i className={clx("block size-2 rounded-sm", part.bar)} />
                  <span>
                    {KB_STATUS_CONFIG[part.key].label} {part.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <Text size="xsmall" weight="plus" className="text-ui-fg-subtle mt-4">
        {t("knowledgeBase.overview.add")}
      </Text>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
        {TILES.map(({ type, Icon, tint }) => (
          <Link
            key={type}
            to={`${knowledgeBaseId}/item/create?t=${type}`}
            className="bg-ui-bg-base shadow-borders-base hover:bg-ui-bg-base-hover txt-compact-xsmall-plus sm:txt-compact-small-plus focus-visible:shadow-borders-focus flex items-center gap-x-2 rounded-lg px-2 py-1.5 outline-none transition-colors sm:gap-x-2.5 sm:px-3 sm:py-2.5"
          >
            <span
              className={clx(
                "grid size-6 place-items-center rounded-md sm:size-7",
                tint,
              )}
            >
              <Icon className="size-3.5 sm:size-4" />
            </span>
            {t(`knowledgeBase.overview.tiles.${type}`)}
          </Link>
        ))}
      </div>
    </section>
  );
};
