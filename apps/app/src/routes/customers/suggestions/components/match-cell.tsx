import type { CustomerMergeSuggestionGetResponseDto } from "@/hooks/api/customer-merge-suggestions";
import { Text } from "@medusajs/ui";
import { IconMail, IconPhone } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = Pick<
  CustomerMergeSuggestionGetResponseDto,
  "matchField" | "matchValue"
>;

/** The shared phone or email, with an icon instead of a raw field name. */
export const MatchCell: FC<Props> = ({ matchField, matchValue }) => {
  const { t } = useTranslation();
  const Icon = matchField === "email" ? IconMail : IconPhone;

  return (
    <div className="flex min-w-0 items-center gap-x-2">
      <Icon
        className="text-ui-fg-muted size-4 shrink-0"
        aria-label={t(`customers.suggestions.match.${matchField}`)}
      />
      <Text size="small" className="truncate">
        {matchValue}
      </Text>
    </div>
  );
};
