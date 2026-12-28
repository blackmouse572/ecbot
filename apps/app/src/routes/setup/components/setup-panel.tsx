import { AUTH_HERO_BACKGROUND } from "@/components/layout/auth-layout/constants";
import { clx } from "@medusajs/ui";
import type { Icon } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";

export type SetupPanelRow = {
  key: string;
  Icon: Icon;
  title: string;
  description: string;
  badge?: ReactNode;
};

type SetupPanelProps = {
  title: string;
  description: string;
  rows: SetupPanelRow[];
  className?: string;
};

/** The dark panel beside each setup step: a heading over a few rows. */
export const SetupPanel: FC<SetupPanelProps> = ({
  title,
  description,
  rows,
  className,
}) => (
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
          {title}
        </h2>
        <p className="txt-small text-ui-fg-on-color/70 animate-text-rise-late">
          {description}
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-white/10 border-t border-white/10">
        {rows.map(({ key, Icon, title, description, badge }, index) => (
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
                {title}
              </span>
              <span className="txt-small text-ui-fg-on-color/70">
                {description}
              </span>
            </div>
            {badge && <div className="shrink-0">{badge}</div>}
          </li>
        ))}
      </ul>
    </div>
  </div>
);
