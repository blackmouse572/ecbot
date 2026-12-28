import type { KnowledgeItemLinkCheckResponseDto } from "@/hooks/api/knowledge-base";
import { Button } from "@medusajs/ui";
import type { UseQueryResult } from "@tanstack/react-query";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { KB_LINK_MAX_ROWS, type KbLinkProvider } from "../constants";
import { LinkSourceAlert } from "./link-source-alert";
import { LinkSourceCard } from "./link-source-card";
import { LinkStateSwap } from "./link-motion";

type Props = {
  /** The app the link opens in, known from the link before the check ends. */
  provider: KbLinkProvider;
  check: UseQueryResult<KnowledgeItemLinkCheckResponseDto>;
};

/**
 * Under the link field (Doop G1, G2): the shared file as a card while it is
 * read and once it can be, or why it can't with a way to check again.
 */
export const LinkCheckResult: FC<Props> = ({ provider, check }) => {
  const { t, i18n } = useTranslation();
  const { data, isFetching, isError } = check;

  const reading = isFetching || (!data && !isError);
  const error = reading ? undefined : isError ? "unreadable" : data?.error;
  if (!error) {
    // One card from reading to readable: its words and badge swap in place.
    return (
      <LinkStateSwap stateKey="card">
        <LinkSourceCard
          provider={(data?.provider as KbLinkProvider) ?? provider}
          reading={reading}
          title={data?.title}
          parts={data?.parts}
          rows={data?.rows}
          words={data?.words}
        />
      </LinkStateSwap>
    );
  }

  const [title, description] =
    error === "not_shared"
      ? [
          t("knowledge_item.link.check.notSharedTitle"),
          provider === "notion"
            ? t("knowledge_item.link.check.notSharedFixNotion")
            : provider === "airtable"
              ? t("knowledge_item.link.check.notSharedFixAirtable")
              : provider === "onedrive_excel" || provider === "onedrive_word"
                ? t("knowledge_item.link.check.notSharedFixOneDrive")
                : t("knowledge_item.link.check.notSharedFix"),
        ]
      : error === "too_many_rows"
        ? [
            // The reader stops counting past the cap, so only the cap is shown.
            t("knowledge_item.link.check.tooManyRowsTitle", {
              max: KB_LINK_MAX_ROWS.toLocaleString(i18n.language),
            }),
            t("knowledge_item.link.check.tooManyRowsFix"),
          ]
        : [
            t("knowledge_item.link.check.unreadableTitle"),
            t("knowledge_item.link.check.unreadableFix"),
          ];

  return (
    <LinkStateSwap stateKey={`error-${error}`}>
      <LinkSourceAlert
        provider={provider}
        variant="error"
        // Same size as the reading card it replaces.
        logoSize="large"
        title={title}
        description={description}
        action={
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => check.refetch()}
          >
            {t("knowledge_item.link.check.again")}
          </Button>
        }
      />
    </LinkStateSwap>
  );
};
