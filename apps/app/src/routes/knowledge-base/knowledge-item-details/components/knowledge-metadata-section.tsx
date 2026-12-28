import { clx, Container, Divider, Heading, StatusBadge } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { Section, SectionRow } from "@repo/ui/common-components";

import type { KnowledgeItemResponseDto } from "@repo/client";
import { useDate } from "../../../../hooks/use-date";
import { KnowledgeItemTypeCell } from "../../knowledge-base-list/components/knowledge-base-list-table/knowledge-item-type-cell";
import { KnowledgeItemStatusCell } from "../../knowledge-base-list/components/knowledge-base-list-table/knowledge-item-status-cell";
import { UserLink } from "../../../../components/common";
import { localizeIngestError } from "../../utils/localize-ingest-error";
import { KnowledgeSendSwitch } from "./knowledge-send-switch";
import { TextSwap } from "@/components/ai-chat/text-swap";
import { linkSourceMeta } from "../../components/link-source-meta";
import { nextLinkUpdate, readLinkSource } from "../../utils/link-source";
import { KnowledgeItemTagListCell } from "../../knowledge-base-list/components/knowledge-base-list-table/knowledge-item-tag-list-cell";

type KnowledgeMetadataSectionProps = {
  item: KnowledgeItemResponseDto;
} & React.HTMLAttributes<HTMLDivElement>;

export const KnowledgeMetadataSection = ({
  item,
  className,
  ...rest
}: KnowledgeMetadataSectionProps) => {
  const { t, i18n } = useTranslation();
  const { getFullDate, getDay } = useDate();
  const link = readLinkSource(item.metadata);

  return (
    <Container className={clx("p-0", className)} {...rest}>
      <div className="flex flex-col gap-y-1 p-6 py-4">
        <Heading>{t("knowledge_item.details")}</Heading>
      </div>
      <Divider variant="dashed" />
      <KnowledgeSendSwitch item={item} />

      <Section variant="spaced">
        <SectionRow title={t("fields.name")} value={item.title} />
        <SectionRow
          title={t("fields.type")}
          value={<KnowledgeItemTypeCell type={item.type} />}
        />
        <SectionRow
          title={t("fields.status")}
          value={<KnowledgeItemStatusCell status={item.status} />}
        />
        {link && (
          <SectionRow
            title={t("knowledge_item.link.source")}
            value={linkSourceMeta(link, t, i18n.language)}
          />
        )}
        {link && item.status === "COMPLETED" && (
          <SectionRow
            title={t("knowledge_item.link.autoUpdate")}
            value={
              link.paused ? (
                <StatusBadge color="orange">
                  {t("knowledge_item.link.paused")}
                </StatusBadge>
              ) : (
                <TextSwap
                  wrap
                  text={t("knowledge_item.link.nextUpdate", {
                    day: getDay(nextLinkUpdate(link.checkedAt)),
                  })}
                />
              )
            }
          />
        )}
        {item.tags && (
          <SectionRow
            title={t("knowledge_item.currentTags")}
            value={<KnowledgeItemTagListCell tags={item.tags} />}
          />
        )}
        {item.errorMessage && (
          <SectionRow
            title={t("fields.errorMessage")}
            value={localizeIngestError(item.errorMessage, t)}
          />
        )}
        <SectionRow
          title={t("fields.createdAt")}
          value={getFullDate(new Date(item.createdAt))}
        />
        {item.createdBy && (
          <SectionRow
            title={t("fields.createdBy")}
            value={<UserLink {...item.createdBy} />}
          />
        )}
        {item.updatedAt && (
          <SectionRow
            title={t("fields.updatedAt")}
            value={getFullDate(new Date(item.updatedAt))}
          />
        )}
        {item.updatedBy && (
          <SectionRow
            title={t("fields.updatedBy")}
            value={<UserLink {...item.updatedBy} />}
          />
        )}
      </Section>
    </Container>
  );
};
