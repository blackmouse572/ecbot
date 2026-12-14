import type { CustomerFactGetResponseDto } from "@/hooks/api/customer-facts";
import { TextSwap } from "@/components/ai-chat/text-swap";
import { useDate } from "@/hooks/use-date";
import { PencilSquare, Trash } from "@medusajs/icons";
import { Badge, Text } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { FACT_KIND_COLOR, FACT_STALE_DAYS } from "./constants";

type Props = {
  fact: CustomerFactGetResponseDto;
  // Left out for people who can't change customers.
  onEdit?: () => void;
  onDelete?: () => void;
  // Set when the fact's message is in the open conversation.
  onViewMessage?: () => void;
};

const KEY = "conversations.customer.panel.facts";
const DAY = 24 * 60 * 60 * 1000;

/** One remembered fact: its kind, the line, who wrote it and when. The
 * list item around it belongs to the section, which animates it. */
export const FactRow: FC<Props> = ({
  fact,
  onEdit,
  onDelete,
  onViewMessage,
}) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const seen = fact.updatedAt ?? fact.createdAt;
  const stale = Date.now() - new Date(seen).getTime() > FACT_STALE_DAYS * DAY;
  // A staff fact edited after it was written reads "sửa", else "thêm".
  const edited =
    !!fact.updatedAt &&
    new Date(fact.updatedAt).getTime() - new Date(fact.createdAt).getTime() >
      1000;
  const by =
    fact.source === "CLASSIFIER"
      ? "bot"
      : edited
        ? "staffEdited"
        : "staffAdded";

  return (
    <div className="flex flex-col gap-y-1.5 px-3 py-2.5">
      <div className="flex items-start justify-between gap-x-2">
        <Badge size="2xsmall" color={FACT_KIND_COLOR[fact.kind]}>
          {t(`${KEY}.kind.${fact.kind}`)}
        </Badge>
        {onEdit && onDelete && (
          <ActionMenu
            groups={[
              {
                actions: [
                  {
                    icon: <PencilSquare />,
                    label: t("actions.edit"),
                    onClick: onEdit,
                  },
                  {
                    icon: <Trash />,
                    label: t("actions.delete"),
                    onClick: onDelete,
                  },
                ],
              },
            ]}
          />
        )}
      </div>
      <Text size="small" className="text-ui-fg-base break-words">
        <TextSwap text={fact.text} wrap />
      </Text>
      <div className="flex flex-wrap items-center gap-x-2">
        <Text size="xsmall" className="text-ui-fg-subtle">
          {t(`${KEY}.by.${by}`, { date: getShortDate(seen) })}
        </Text>
        {onViewMessage && (
          <button
            type="button"
            onClick={onViewMessage}
            className="txt-compact-xsmall text-ui-fg-interactive hover:text-ui-fg-interactive-hover"
          >
            {t(`${KEY}.viewMessage`)}
          </button>
        )}
      </div>
      {stale && (
        <Text size="xsmall" className="text-ui-tag-orange-text">
          {t(`${KEY}.stale`)}
        </Text>
      )}
    </div>
  );
};
