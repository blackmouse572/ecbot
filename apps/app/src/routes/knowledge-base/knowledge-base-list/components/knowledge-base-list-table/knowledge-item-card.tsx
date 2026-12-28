import { Dither } from "@/components/common/dither/dither";
import { useDate } from "@/hooks/use-date";
import { localizeIngestError } from "@/routes/knowledge-base/utils/localize-ingest-error";
import { BadgeListSummary } from "@repo/ui/common-components";
import type { KnowledgeItemResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { KnowledgeItemRetryButton } from "../knowledge-overview/knowledge-item-retry-button";
import { KnowledgeItemStatusCell } from "./knowledge-item-status-cell";
import { KnowledgeItemTypeIcon } from "./knowledge-item-type-icon";
import { LinkSourceLogo } from "@/routes/knowledge-base/components/link-source-logo";
import { LinkUpdateButton } from "@/routes/knowledge-base/components/link-update-button";
import { readLinkSource } from "@/routes/knowledge-base/utils/link-source";
import { linkWarning } from "@/routes/knowledge-base/utils/link-warning";

type Props = {
  item: KnowledgeItemResponseDto;
};

/**
 * One item on a phone (Doop 08h): title and status, then the agents using
 * it, its tags and the day it last changed. A failed item gives the reason
 * and Xử lý lại instead, over a red dither.
 */
export const KnowledgeItemCard: FC<Props> = ({ item }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const failed = item.status === "FAILED";
  const used = item.chatbotCount ?? 0;
  const provider = readLinkSource(item.metadata)?.provider;
  // A shared file whose last update failed: orange, with Thử lại.
  const warning = linkWarning(item, t);

  return (
    <div className="relative isolate -m-3 flex flex-col gap-y-1 rounded-lg p-3">
      {failed && <Dither tone="red" cx="0" cy="100%" rx={44} ry={40} />}
      {warning && <Dither tone="orange" cx="0" cy="100%" rx={44} ry={40} />}
      <div className="flex min-w-0 items-center gap-x-2">
        {provider ? (
          <LinkSourceLogo provider={provider} size="2xsmall" />
        ) : (
          <KnowledgeItemTypeIcon
            type={item.type}
            mime={item.attachment?.mime}
          />
        )}
        <span className="txt-compact-small-plus min-w-0 flex-1 truncate">
          {item.title}
        </span>
        <KnowledgeItemStatusCell status={item.status} />
      </div>
      {failed ? (
        <div className="flex min-w-0 items-center gap-x-2 pl-7">
          <span className="text-ui-fg-error txt-compact-xsmall min-w-0 flex-1 truncate">
            {item.errorMessage && localizeIngestError(item.errorMessage, t)}
          </span>
          <KnowledgeItemRetryButton item={item} />
        </div>
      ) : warning ? (
        <div className="flex min-w-0 items-center gap-x-2 pl-7">
          <span className="text-ui-tag-orange-text txt-compact-xsmall min-w-0 flex-1 truncate">
            {warning}
          </span>
          <LinkUpdateButton item={item} label="retry" />
        </div>
      ) : (
        <div className="text-ui-fg-subtle txt-compact-xsmall flex min-w-0 items-center gap-x-1.5 pl-7">
          <span className={used > 0 ? undefined : "text-ui-fg-muted"}>
            {used > 0
              ? t("knowledgeBase.list.usedBy", { count: used })
              : t("knowledgeBase.list.notUsed")}
          </span>
          {item.tags && item.tags.length > 0 && (
            <>
              <span aria-hidden>·</span>
              <BadgeListSummary rounded list={item.tags} />
            </>
          )}
          <span aria-hidden>·</span>
          <span className="whitespace-nowrap">
            {getShortDate(item.updatedAt ?? item.createdAt)}
          </span>
        </div>
      )}
    </div>
  );
};
