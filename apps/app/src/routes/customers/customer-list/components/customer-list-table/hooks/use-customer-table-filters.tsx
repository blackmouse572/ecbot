import {
  CUSTOMER_PERMISSIONS,
  CUSTOMER_STAGES,
} from "@/components/customer-marketing";
import { arrivalSourceParam } from "@/components/customer-arrival/arrival-source-param";
import { ARRIVAL_KINDS } from "@/components/customer-arrival/constants";
import { useArrivalText } from "@/components/customer-arrival/use-arrival-text";
import type { Filter } from "@/components/table/data-table";
import { useCustomerArrivalReport } from "@/hooks/api/customer-arrivals";
import { useCustomerTagList } from "@/hooks/api/customer-tags";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

/** Nhãn, Giai đoạn, Nhận ưu đãi, Lâu không nhắn and Đến từ facets
 * above the customer table. Đến qua (one Khách đến từ row) shows only while a
 * row opened the list, so it can be cleared. */
export const useCustomerTableFilters = (): Filter[] => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { tags } = useCustomerTagList();
  // A Khách đến từ row names its source from the longest report.
  const arrivalSource = searchParams.get("arrivalSource") ?? "";
  const arrivalText = useArrivalText();
  const { report } = useCustomerArrivalReport("90d", !!arrivalSource);
  const arrivalRows = report?.rows;

  return useMemo<Filter[]>(
    () => [
      {
        key: "tag",
        label: t("customers.list.tags"),
        type: "select",
        multiple: true,
        searchable: true,
        options: tags.map((tag) => ({
          value: tag.id,
          label: tag.emoji ? `${tag.emoji} ${tag.name}` : tag.name,
        })),
      },
      {
        key: "stage",
        label: t("customers.list.stage"),
        type: "select",
        multiple: true,
        options: CUSTOMER_STAGES.map((value) => ({
          value,
          label: t(`customerMarketing.stage.${value}`),
        })),
      },
      {
        key: "permission",
        label: t("customers.list.permission"),
        type: "select",
        multiple: true,
        options: CUSTOMER_PERMISSIONS.map((value) => ({
          value,
          label: t(`customerMarketing.permission.${value}`),
        })),
      },
      {
        key: "dormant",
        label: t("customers.list.dormant"),
        type: "select",
        options: ["true", "false"].map((value) => ({
          value,
          label: t(`customers.list.dormantOptions.${value}`),
        })),
      },
      {
        key: "arrival",
        label: t("customers.list.arrival"),
        type: "select",
        multiple: true,
        options: ARRIVAL_KINDS.map((value) => ({
          value,
          label: t(`customerArrival.kind.${value}`),
        })),
      },
      ...(arrivalSource
        ? [
            {
              key: "arrivalSource",
              label: t("customers.list.arrivalSource"),
              type: "select" as const,
              options: [
                {
                  value: arrivalSource,
                  label: (() => {
                    const row = arrivalRows?.find(
                      (r) => arrivalSourceParam(r) === arrivalSource,
                    );
                    return row ? arrivalText(row).title : arrivalSource;
                  })(),
                },
              ],
            },
          ]
        : []),
    ],
    [t, tags, arrivalSource, arrivalRows, arrivalText],
  );
};
