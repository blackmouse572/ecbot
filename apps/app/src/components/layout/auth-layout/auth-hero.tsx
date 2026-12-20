import { clx } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import {
  AUTH_HERO_APP_PREVIEW,
  AUTH_HERO_BACKGROUND,
  AUTH_HERO_PILLS,
} from "./constants";

function AuthHero({
  variant,
  className,
}: {
  variant: keyof typeof AUTH_HERO_BACKGROUND;
  className?: string;
}) {
  const { t } = useTranslation(undefined, { keyPrefix: "app.auth.hero" });
  const isSignup = variant === "signup";

  return (
    <div
      className={clx(
        "relative flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-[10px] bg-cover bg-center",
        // Login and sign-up swap this artwork: fade it in, no movement.
        "transition-opacity duration-[180ms] ease-out starting:opacity-0",
        isSignup ? "justify-start pt-16" : "justify-end pb-20",
        className,
      )}
      style={{ backgroundImage: `url(${AUTH_HERO_BACKGROUND[variant]})` }}
    >
      {/* One scrim for both artworks: the sign-up stripes are near-white in the middle. */}
      <div
        aria-hidden
        className={clx(
          "pointer-events-none absolute inset-x-0 h-1/2 from-black/25 to-transparent",
          isSignup ? "top-0 bg-gradient-to-b" : "bottom-0 bg-gradient-to-t",
        )}
      />
      <div className="relative flex shrink-0 flex-col items-center gap-5 px-10 text-center">
        {/* A display size outside the UI scale (artwork, not app chrome), with
            a 1.3 line so stacked Vietnamese diacritics never touch. */}
        <h2 className="text-ui-fg-on-color max-w-[560px] text-[34px] leading-[1.3] font-medium tracking-tight text-balance">
          {t(`${variant}.title`)}
        </h2>
        <ul className="flex max-w-[520px] flex-wrap justify-center gap-x-2.5 gap-y-2">
          {AUTH_HERO_PILLS.map(({ key, Icon }) => (
            <li
              key={key}
              className="bg-ui-bg-base text-ui-fg-subtle shadow-borders-base txt-compact-small-plus flex h-[30px] items-center gap-2 rounded-full py-0 pr-3 pl-[3px]"
            >
              <span className="bg-ui-bg-subtle-hover shadow-borders-base flex size-6 items-center justify-center rounded-full">
                <Icon size={16} stroke={1.5} aria-hidden />
              </span>
              {t(`pills.${key}`)}
            </li>
          ))}
        </ul>
      </div>
      {/* In flow under the text, so longer copy pushes it down, never under it. */}
      {isSignup && (
        <img
          src={AUTH_HERO_APP_PREVIEW}
          alt=""
          className="relative mt-12 ml-11 w-[900px] max-w-none shrink-0 rounded-xl shadow-[0_20px_50px_rgba(90,20,0,0.25)]"
        />
      )}
    </div>
  );
}

export { AuthHero };
