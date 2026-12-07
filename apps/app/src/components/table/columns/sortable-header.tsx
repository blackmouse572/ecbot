import { ArrowDownMini, ArrowUpMini } from "@medusajs/icons";
import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useSearchParams } from "react-router-dom";

type Props = {
  /** The API's orderBy field. */
  field: string;
  label: string;
  /** The list sorts by this column, newest first, when the URL names none. */
  isDefault?: boolean;
};

/**
 * A column title that sorts the list: the first click sorts descending, the
 * next flips it. Writes `order` (`-field` for descending) and goes back to
 * page 1.
 */
export const SortableHeader: FC<Props> = ({ field, label, isDefault }) => {
  const [params, setParams] = useSearchParams();
  const order = params.get("order");
  const direction =
    order === `-${field}` || (!order && isDefault)
      ? "descending"
      : order === field
        ? "ascending"
        : "none";

  const sort = () =>
    setParams((prev) => {
      prev.set("order", direction === "descending" ? field : `-${field}`);
      prev.delete("page");
      return prev;
    });

  const Icon = direction === "ascending" ? ArrowUpMini : ArrowDownMini;

  return (
    <button
      type="button"
      aria-sort={direction}
      onClick={sort}
      className="hover:text-ui-fg-base flex items-center gap-x-1 outline-none"
    >
      {label}
      <Icon
        className={clx("text-ui-fg-muted", direction === "none" && "invisible")}
      />
    </button>
  );
};
