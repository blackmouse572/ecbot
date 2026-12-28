import { Badge, Text } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { readLinkSource } from "../../utils/link-source";

type KnowledgeUrlPreviewProps = {
  item: KnowledgeItemResponseDto;
};

/**
 * What the agent read from a website: the address, the start page's title
 * and the start of the text, and how many pages it read (`metadata`, set by
 * ingest), so the owner can check the page was actually read.
 */
export const KnowledgeUrlPreview: FC<KnowledgeUrlPreviewProps> = ({ item }) => {
  const { t, i18n } = useTranslation();
  const { metadata } = item;
  // A shared file (Google Sheets, Docs, Slides): its tabs and what was learned.
  const link = readLinkSource(metadata);
  const number = (value: number) => value.toLocaleString(i18n.language);
  const sections = number(Number(metadata?.chunkCount ?? 0));
  const pageTitle =
    typeof metadata?.pageTitle === "string" ? metadata.pageTitle : undefined;
  const preview =
    typeof metadata?.preview === "string" ? metadata.preview : undefined;

  return (
    <div className="flex flex-col gap-y-4">
      <div className="flex flex-col gap-y-1">
        {pageTitle && (
          <Text weight="plus" className="text-ui-fg-base break-words">
            {pageTitle}
          </Text>
        )}
        <Text size="small" className="text-ui-fg-muted break-all">
          {item.content}
        </Text>
      </div>
      {link && link.parts.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {link.parts.map((part) => (
            <Badge key={part.name} size="2xsmall" color="grey">
              {part.name} · {number(part.rows)}
            </Badge>
          ))}
        </div>
      )}
      {preview && (
        <Text className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-ui-bg-subtle p-3 text-ui-fg-subtle">
          {preview}
        </Text>
      )}
      <Text size="small" className="text-ui-fg-subtle">
        {item.status === "COMPLETED" && link
          ? link.provider === "airtable"
            ? t("knowledge_item.link.learnedViewRows", {
                count: link.rows,
                rows: number(link.rows),
                sections,
              })
            : link.provider === "google_sheets" ||
                link.provider === "onedrive_excel"
              ? t("knowledge_item.link.learnedRows", {
                  count: link.rows,
                  rows: number(link.rows),
                  tabs: t("knowledge_item.link.tabs", {
                    count: link.parts.length,
                    value: number(link.parts.length),
                  }),
                  sections,
                })
              : t("knowledge_item.link.learnedWords", {
                  count: link.words,
                  words: number(link.words),
                  sections,
                })
          : item.status === "COMPLETED"
            ? t("knowledge_item.url_learned", {
                count: Number(metadata?.pagesCrawled ?? 1),
                sections: Number(metadata?.chunkCount ?? 0),
              })
            : item.status === "FAILED"
              ? t("knowledge_item.url_learn_failed")
              : t("knowledge_item.url_not_learned_yet")}
      </Text>
    </div>
  );
};
