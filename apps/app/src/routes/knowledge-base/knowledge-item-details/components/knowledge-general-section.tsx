import { Container, Heading, Text } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { useDate } from "@/hooks/use-date";
import { KnowledgeBaseActions } from "../../knowledge-base-list/components/knowledge-base-list-table";
import { LinkSourceAlert } from "../../components/link-source-alert";
import { LinkSourceLogo } from "../../components/link-source-logo";
import { LinkUpdateButton } from "../../components/link-update-button";
import { LinkReveal } from "../../components/link-motion";
import { TextSwap } from "@/components/ai-chat/text-swap";
import { linkReasonKey, readLinkSource } from "../../utils/link-source";

type KnowledgeGeneralSectionProps = {
  item: KnowledgeItemResponseDto;
};

export const KnowledgeGeneralSection = ({
  item,
}: KnowledgeGeneralSectionProps) => {
  const { t } = useTranslation();
  const { getShortDate, getDay } = useDate();
  // A shared file the agent has learned (Doop G3, G4): its logo, when it
  // was last updated, Cập nhật ngay, and why the last update failed.
  const link =
    item.status === "COMPLETED" ? readLinkSource(item.metadata) : undefined;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <div className="flex min-w-0 items-center gap-x-3">
          {link && <LinkSourceLogo provider={link.provider} />}
          <div className="flex min-w-0 flex-col gap-y-1">
            <Heading className="truncate">{item.title}</Heading>
            {link?.checkedAt && !link.error && (
              // A finished update slides the new time in.
              <Text size="small" className="text-ui-fg-subtle flex">
                <TextSwap
                  text={t("knowledge_item.link.checkedAt", {
                    when: getShortDate(link.checkedAt, { inSentence: true }),
                  })}
                />
              </Text>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-x-2">
          {link && !link.error && (
            <LinkUpdateButton item={item} label="update" />
          )}
          <KnowledgeBaseActions
            item={item}
            knowledgeBaseId={item.knowledgeBaseId}
          />
        </div>
      </div>
      <LinkReveal show={!!link?.error}>
        {link?.error && (
          <div className="px-6 py-4">
            <LinkSourceAlert
              provider={link.provider}
              variant="warning"
              title={t(linkReasonKey(link.error))}
              description={t("knowledge_item.link.keepsCopy", {
                day: getDay(item.processedAt),
              })}
              action={<LinkUpdateButton item={item} label="retry" />}
            />
          </div>
        )}
      </LinkReveal>
    </Container>
  );
};
