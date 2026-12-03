import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { Skeleton, Text } from "@medusajs/ui";
import { NoRecords } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SuggestionCard } from "./suggestion-card";

type Props = { posts: MarketingPostGetResponseDto[]; isLoading: boolean };

/** Gợi ý: this week's suggestions as cards, none posted before Duyệt. */
export const SuggestionList: FC<Props> = ({ posts, isLoading }) => {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="grid gap-4 p-6 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-72 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!posts.length) {
    return (
      <NoRecords
        title={t("marketing.suggestions.emptyTitle")}
        message={t("marketing.suggestions.emptyMessage")}
        action={{
          label: t("marketing.suggestSettings.title"),
          to: "suggest-settings",
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-y-4 p-6">
      <Text size="small" className="text-ui-fg-subtle">
        {t("marketing.suggestions.hint")}
      </Text>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {posts.map((post) => (
          <SuggestionCard key={post.id} post={post} />
        ))}
      </div>
    </div>
  );
};
