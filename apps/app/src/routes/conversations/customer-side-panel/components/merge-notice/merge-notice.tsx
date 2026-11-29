import {
  useCustomerMergeSuggestionList,
  useDismissMerge,
  usePendingMergeCustomerIds,
} from "@/hooks/api/customer-merge-suggestions";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { CustomerChip } from "@/routes/customers/suggestions/components/customer-chip";
import { Button, Text, toast } from "@medusajs/ui";
import { IconUsers } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

interface Props {
  customerId: string;
}

/** Shown while the open customer has a pending Hồ sơ trùng pair. */
export const MergeNotice: FC<Props> = ({ customerId }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const location = useLocation();
  const { customerIds } = usePendingMergeCustomerIds();
  const { suggestions, totalData } = useCustomerMergeSuggestionList(
    { status: "PENDING", customerId, perPage: 1 },
    // Only customers in a pending pair ask for theirs.
    { enabled: customerIds.has(customerId) },
  );
  const dismiss = useDismissMerge();
  const suggestion = suggestions[0];

  if (!customerIds.has(customerId) || !suggestion) return null;

  const other =
    suggestion.customerA.id === customerId
      ? suggestion.customerB
      : suggestion.customerA;

  const handleDismiss = async () => {
    try {
      await dismiss.mutateAsync(suggestion.id);
      toast.success(t("customers.suggestions.toast.dismissed"));
    } catch {
      toast.error(t("customers.suggestions.toast.dismissFailed"));
    }
  };

  return (
    <div className="bg-ui-bg-base shadow-elevation-card-rest flex flex-col gap-y-3 rounded-lg px-3 py-3">
      <div className="flex items-center gap-x-2">
        <IconUsers className="text-ui-tag-orange-icon size-4" aria-hidden />
        <Text size="small" weight="plus">
          {t("customers.suggestions.notice.title", { count: totalData })}
        </Text>
      </div>
      <CustomerChip customer={other} />
      <div className="flex items-center gap-x-2">
        <Button variant="secondary" size="small" asChild>
          <Link
            to={`/${workspaceSlug}/${ROUTES.CustomerSuggestions}/${suggestion.id}`}
            state={{ from: `${location.pathname}${location.search}` }}
          >
            {t("customers.suggestions.actions.review")}
          </Link>
        </Button>
        <Button
          variant="transparent"
          size="small"
          type="button"
          onClick={handleDismiss}
          isLoading={dismiss.isPending}
        >
          {t("customers.suggestions.actions.dismiss")}
        </Button>
      </div>
    </div>
  );
};
