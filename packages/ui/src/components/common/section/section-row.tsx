import { Text, clx } from "@medusajs/ui";
import { type ReactNode } from "react";

export type SectionRowProps = {
  title: ReactNode;
  value?: ReactNode | string | null;
  actions?: ReactNode;
};

export const SectionRow = ({ title, value, actions }: SectionRowProps) => {
  const isValueString = typeof value === "string" || !value;

  return (
    <div
      className={clx(
        `text-ui-fg-subtle grid w-full grid-cols-2 items-center gap-4 px-6 py-4`,
        {
          "grid-cols-[1fr_1fr_28px]": !!actions,
        },
      )}
    >
      <Text
        size="small"
        weight="plus"
        leading="compact"
        className="wrap-anywhere min-w-0"
      >
        {title}
      </Text>

      {isValueString ? (
        <Text
          size="small"
          leading="compact"
          className="wrap-anywhere min-w-0 whitespace-pre-line text-pretty"
        >
          {value ?? "-"}
        </Text>
      ) : (
        <div className="wrap-anywhere flex min-w-0 max-w-full flex-wrap gap-1">
          {value}
        </div>
      )}

      {actions && <div>{actions}</div>}
    </div>
  );
};
