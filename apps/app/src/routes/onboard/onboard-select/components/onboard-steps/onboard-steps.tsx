import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** The sign-up progress dots: the current step is a wider bar. */
export const OnboardSteps: FC<{ step: number; total: number }> = ({
  step,
  total,
}) => {
  const { t } = useTranslation();

  return (
    <div
      role="img"
      aria-label={t("onboard.steps", { step, total })}
      className="flex items-center gap-x-1.5"
    >
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={clx(
            "h-1.5 rounded-full transition-[width,background-color]",
            index + 1 === step
              ? "bg-ui-fg-interactive w-4"
              : "bg-ui-border-strong w-1.5",
          )}
        />
      ))}
    </div>
  );
};
