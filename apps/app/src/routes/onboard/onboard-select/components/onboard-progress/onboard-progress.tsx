import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  /** 1-based step the owner is on. */
  current: number;
  total: number;
};

/** The sign-up's step dots, drawn like the product tour's. */
export const OnboardProgress: FC<Props> = ({ current, total }) => {
  const { t } = useTranslation();
  return (
    <div
      role="img"
      aria-label={t("guide.tour.progress", { current, total })}
      className="flex items-center gap-1.5"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={clx(
            "h-1.5 rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none",
            i + 1 === current
              ? "bg-ui-fg-interactive w-4"
              : i + 1 < current
                ? "bg-ui-fg-interactive w-1.5 opacity-45"
                : "bg-ui-border-strong w-1.5",
          )}
        />
      ))}
    </div>
  );
};
