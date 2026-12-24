import { Button } from "@medusajs/ui";
import { useTranslation } from "react-i18next";

type PaginationProps = {
  count: number;
  pageSize: number;
  pageCount: number;
  pageIndex: number;
  canPreviousPage: boolean;
  canNextPage: boolean;
  previousPage: () => void;
  nextPage: () => void;
};

/**
 * "1 đến 20 trong 128 kết quả", the page and Trước / Tiếp. The lists show it
 * only past one page, or on a page past the last (a stale link, a list that
 * shrank), where only Trước is left to say.
 */
export const DataTablePagination = ({
  count,
  pageSize,
  pageCount,
  pageIndex,
  canPreviousPage,
  canNextPage,
  previousPage,
  nextPage,
}: PaginationProps) => {
  const { t, i18n } = useTranslation();
  const number = (value: number) => value.toLocaleString(i18n.language);
  const from = count === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(count, (pageIndex + 1) * pageSize);
  const pastLast = pageIndex >= Math.max(pageCount, 1);

  return (
    <div className="txt-compact-small-plus text-ui-fg-subtle flex w-full flex-shrink-0 items-center justify-between px-3 py-4 tabular-nums max-sm:flex-col max-sm:items-start max-sm:gap-y-1 [&_p]:whitespace-nowrap">
      <p className="px-3 py-[5px]">
        {!pastLast &&
          t("general.range", {
            from: number(from),
            to: number(to),
            count: number(count),
          })}
      </p>
      <div className="flex items-center gap-x-2">
        {!pastLast && (
          <p className="px-3 py-[5px]">
            {t("general.pageOf", {
              page: number(pageIndex + 1),
              pages: number(Math.max(pageCount, 1)),
            })}
          </p>
        )}
        <Button
          type="button"
          variant="transparent"
          onClick={previousPage}
          disabled={!canPreviousPage}
        >
          {t("general.prev")}
        </Button>
        <Button
          type="button"
          variant="transparent"
          onClick={nextPage}
          disabled={!canNextPage}
        >
          {t("general.next")}
        </Button>
      </div>
    </div>
  );
};
