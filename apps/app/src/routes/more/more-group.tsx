import { ChevronRightMini } from "@medusajs/icons";
import { Container, Text, clx } from "@medusajs/ui";
import { type FC, type ReactNode, useId } from "react";
import { Link } from "react-router-dom";

export type Row = {
  label: string;
  to: string;
  icon?: ReactNode;
  badge?: ReactNode;
  /** A sub-page, shown under its section. */
  nested?: boolean;
};
export type Group = { label?: string; rows: Row[] };

type MoreGroupProps = { group: Group; from: string };

/** One card of rows on the Thêm page, under its group name if it has one. */
export const MoreGroup: FC<MoreGroupProps> = ({ group, from }) => {
  const labelId = useId();

  return (
    <section className="flex flex-col gap-y-2">
      {group.label && (
        <Text
          id={labelId}
          size="small"
          weight="plus"
          leading="compact"
          className="text-ui-fg-muted px-1"
        >
          {group.label}
        </Text>
      )}
      <Container className="overflow-hidden p-0">
        <ul
          aria-labelledby={group.label ? labelId : undefined}
          className="divide-y"
        >
          {group.rows.map((row) => (
            <li key={row.to}>
              <Link
                to={row.to}
                state={{ from }}
                className={clx(
                  "hover:bg-ui-bg-base-hover transition-fg flex items-center gap-x-3 py-3 pr-3 outline-none",
                  "focus-visible:bg-ui-bg-base-hover",
                  row.nested ? "pl-12" : "pl-4",
                )}
              >
                {!row.nested && (
                  <span className="text-ui-fg-subtle flex size-5 items-center justify-center">
                    {row.icon}
                  </span>
                )}
                <Text
                  size="small"
                  weight={row.nested ? "regular" : "plus"}
                  leading="compact"
                  className={clx("flex-1", { "text-ui-fg-subtle": row.nested })}
                >
                  {row.label}
                </Text>
                {row.badge}
                <ChevronRightMini className="text-ui-fg-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
};
