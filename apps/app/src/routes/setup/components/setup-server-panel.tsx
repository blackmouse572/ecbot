import { AUTH_HERO_BACKGROUND } from "@/components/layout/auth-layout/constants";
import { clx, StatusBadge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SETUP_PANEL_ROWS, type SetupPanelRowKey } from "../constants";

type SetupServerPanelProps = {
  emailEnabled: boolean;
  className?: string;
};

/** What the owner sets up now and what can wait, beside the setup form. */
export const SetupServerPanel: FC<SetupServerPanelProps> = ({
  emailEnabled,
  className,
}) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup.panel" });

  const badge = (key: SetupPanelRowKey) => {
    if (key === "account") {
      return <StatusBadge color="blue">{t("now")}</StatusBadge>;
    }
    if (key === "email" && emailEnabled) {
      return <StatusBadge color="green">{t("ready")}</StatusBadge>;
    }
    return <StatusBadge color="grey">{t("later")}</StatusBadge>;
  };

  return (
    <div
      className={clx(
        "relative flex h-full min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-[10px] bg-cover bg-center px-12 pb-14",
        className,
      )}
      style={{ backgroundImage: `url(${AUTH_HERO_BACKGROUND.login})` }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-black/60"
      />
      <div className="relative flex flex-col gap-y-6">
        <div className="flex flex-col gap-y-2">
          <h2 className="text-ui-fg-on-color animate-text-rise text-[28px] leading-[1.3] font-medium tracking-tight">
            {t("title")}
          </h2>
          <p className="txt-small text-ui-fg-on-color/70 animate-text-rise-late">
            {t("description")}
          </p>
        </div>
        <ul className="flex flex-col divide-y divide-white/10 border-t border-white/10">
          {SETUP_PANEL_ROWS.map(({ key, Icon }, index) => (
            <li
              key={key}
              className="animate-reveal flex items-center gap-x-3 py-4"
              // After the heading has risen, one row at a time.
              style={{ animationDelay: `${120 + index * 60}ms` }}
            >
              <Icon
                size={18}
                stroke={1.5}
                aria-hidden
                className="text-ui-fg-on-color shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="txt-compact-small-plus text-ui-fg-on-color">
                  {t(`rows.${key}.title`)}
                </span>
                <span className="txt-small text-ui-fg-on-color/70">
                  {t(`rows.${key}.description`)}
                </span>
              </div>
              <div className="shrink-0">{badge(key)}</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
