import { _DataTable } from "@/components/table/data-table";
import {
  useCustomerMergeSuggestionList,
  useDismissMerge,
  type CustomerMergeSuggestionGetResponseDto,
  type CustomerMergeSuggestionStatus,
} from "@/hooks/api/customer-merge-suggestions";
import { useDataTable } from "@/hooks/use-data-table";
import { Container, Heading, Tabs, Text, toast } from "@medusajs/ui";
import { IconUsersGroup } from "@tabler/icons-react";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useSearchParams } from "react-router-dom";
import { SUGGESTION_PAGE_SIZE, SUGGESTION_STATUSES } from "./constants";
import { useSuggestionColumns } from "./hooks/use-suggestion-columns";

const STATUS_PARAM = "status";

const isStatus = (
  value: string | null,
): value is CustomerMergeSuggestionStatus =>
  SUGGESTION_STATUSES.includes(value as CustomerMergeSuggestionStatus);

/** Hồ sơ trùng: pairs of profiles that share a phone or an email. */
export const CustomersSuggestions = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const param = searchParams.get(STATUS_PARAM);
  const status: CustomerMergeSuggestionStatus = isStatus(param)
    ? param
    : "PENDING";
  const page = Number(searchParams.get("page")) || 1;

  const setStatus = (next: CustomerMergeSuggestionStatus) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set(STATUS_PARAM, next);
        params.delete("page");

        return params;
      },
      { replace: true },
    );

  const { suggestions, totalData, isPending, isError } =
    useCustomerMergeSuggestionList({
      status,
      page,
      perPage: SUGGESTION_PAGE_SIZE,
    });
  const counts = useStatusCounts();

  const dismiss = useDismissMerge();
  const handleDismiss = useCallback(
    async (suggestion: CustomerMergeSuggestionGetResponseDto) => {
      try {
        await dismiss.mutateAsync(suggestion.id);
        toast.success(t("customers.suggestions.toast.dismissed"));
      } catch {
        toast.error(t("customers.suggestions.toast.dismissFailed"));
      }
    },
    [dismiss, t],
  );
  const columns = useSuggestionColumns({ onDismiss: handleDismiss });

  const { table } = useDataTable({
    data: suggestions,
    columns,
    count: totalData,
    pageSize: SUGGESTION_PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (isError) {
    throw new Error(t("customers.suggestions.loadFailed"));
  }

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="divide-y p-0">
        <div className="flex flex-wrap items-start justify-between gap-4 px-6 py-4">
          <div>
            <Heading level="h2">{t("customers.suggestions.title")}</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t("customers.suggestions.description")}
            </Text>
          </div>
          <Tabs
            value={status}
            onValueChange={(value) => isStatus(value) && setStatus(value)}
          >
            <Tabs.List>
              {SUGGESTION_STATUSES.map((option) => (
                <Tabs.Trigger key={option} value={option}>
                  {t(`customers.suggestions.status.${option}`)}
                  {counts[option] ? (
                    <span className="text-ui-fg-muted ml-1.5 tabular-nums">
                      {counts[option]}
                    </span>
                  ) : null}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </Tabs>
        </div>
        <_DataTable
          table={table}
          columns={columns}
          count={totalData}
          pageSize={SUGGESTION_PAGE_SIZE}
          pagination
          // isPending, not isLoading: it also covers the first paint before
          // the workspace is known, so the table frame shows at once.
          isLoading={isPending}
          noRecords={{
            title: t(`customers.suggestions.empty.${status}.title`),
            message:
              status === "PENDING"
                ? t("customers.suggestions.empty.PENDING.message")
                : undefined,
            icon: <IconUsersGroup />,
            action:
              status === "PENDING" && counts.MERGED
                ? {
                    label: t("customers.suggestions.empty.PENDING.action"),
                    onClick: () => setStatus("MERGED"),
                  }
                : undefined,
          }}
        />
      </Container>
      <Outlet />
    </div>
  );
};

/** One small query per tab, for the counts beside the tab names. */
const useStatusCounts = () => {
  const pending = useCustomerMergeSuggestionList({
    status: "PENDING",
    perPage: 1,
  });
  const merged = useCustomerMergeSuggestionList({
    status: "MERGED",
    perPage: 1,
  });
  const dismissed = useCustomerMergeSuggestionList({
    status: "DISMISSED",
    perPage: 1,
  });

  return {
    PENDING: pending.totalData,
    MERGED: merged.totalData,
    DISMISSED: dismissed.totalData,
  } satisfies Record<CustomerMergeSuggestionStatus, number>;
};
