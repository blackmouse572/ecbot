import { ChevronDownMini } from "@medusajs/icons";
import { Text, clx } from "@medusajs/ui";
import { useState, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  /** What is set now, in words: "Chờ 10 giây, thử lại 1 lần". */
  summary: string;
  children: ReactNode;
};

/** Nâng cao: settings most tools never change, folded under one line. */
export const AdvancedBox: FC<Props> = ({ summary, children }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <div className="shadow-elevation-card-rest bg-ui-bg-base rounded-lg">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-x-4 rounded-lg px-4 py-3 text-left outline-none focus-visible:shadow-borders-focus"
      >
        <span className="flex min-w-0 flex-col">
          <Text size="small" weight="plus">
            {t("tools.steps.advanced")}
          </Text>
          <Text size="small" className="text-ui-fg-subtle truncate">
            {summary}
          </Text>
        </span>
        <ChevronDownMini
          className={clx(
            "text-ui-fg-muted shrink-0 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div className="border-ui-border-base flex flex-col gap-y-6 border-t px-4 py-4">
          {children}
        </div>
      )}
    </div>
  );
};
