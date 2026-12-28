import { clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

type SetupLayoutProps = {
  /** 1-based step of the first-run setup. */
  step: number;
  title: string;
  description: string;
  panel: ReactNode;
  children: ReactNode;
};

const SETUP_STEPS = 2;

/** A first-run setup step: step dots, logo and heading over the form, panel beside. */
export const SetupLayout: FC<SetupLayoutProps> = ({
  step,
  title,
  description,
  panel,
  children,
}) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup" });

  return (
    <div className="bg-ui-bg-subtle flex h-screen w-screen items-center gap-x-4 p-4">
      <div className="flex h-full flex-1 flex-col items-center overflow-y-auto">
        {/* my-auto centres the column but lets a long one scroll from the top. */}
        <div className="my-auto flex w-[340px] max-w-full flex-col items-center gap-y-6 py-6">
          <div className="flex flex-col items-center gap-y-4 text-center">
            <div
              role="img"
              aria-label={t("step", { step, total: SETUP_STEPS })}
              className="flex items-center gap-x-1"
            >
              {Array.from({ length: SETUP_STEPS }, (_, index) => (
                <span
                  key={index}
                  className={clx(
                    "h-1 rounded-full transition-[width,background-color] duration-300 ease-out",
                    index + 1 === step
                      ? "bg-ui-fg-interactive w-4"
                      : "bg-ui-border-strong w-1",
                  )}
                />
              ))}
            </div>
            <div className="bg-ui-button-neutral shadow-buttons-neutral after:button-neutral-gradient relative flex size-8 shrink-0 items-center justify-center rounded-lg after:inset-0 after:content-['']">
              <img
                src="/favicon/favicon.svg"
                alt="Ecbot"
                width={32}
                height={32}
                className="size-5"
              />
            </div>
            <div className="flex flex-col gap-y-1">
              <h1 className="text-ui-fg-base animate-text-rise text-base leading-normal font-medium">
                {title}
              </h1>
              <p className="txt-compact-xsmall-plus text-ui-fg-muted animate-text-rise-late">
                {description}
              </p>
            </div>
          </div>
          {children}
        </div>
      </div>
      {panel}
    </div>
  );
};
