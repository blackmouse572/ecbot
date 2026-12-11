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
        "relative h-full min-w-0 flex-1 overflow-hidden rounded-[10px] bg-cover bg-center",
        className,
      )}
      style={{ backgroundImage: `url(${AUTH_HERO_BACKGROUND[variant]})` }}
    >
      <div
        className={clx(
          "absolute inset-x-0 flex flex-col items-center gap-5 px-10 text-center",
          isSignup ? "top-16" : "bottom-20",
        )}
      >
        <h2 className="max-w-[560px] text-[34px] leading-[1.15] font-bold tracking-tight text-balance text-white">
          {t(`${variant}.title`)}
        </h2>
        <ul className="flex max-w-[520px] flex-wrap justify-center gap-x-2.5 gap-y-2">
          {AUTH_HERO_PILLS.map(({ key, Icon }) => (
            <li
              key={key}
              className="bg-ui-bg-base text-ui-fg-subtle shadow-borders-base txt-compact-small-plus flex h-[30px] items-center gap-2 rounded-full py-0 pr-3 pl-[3px]"
            >
              <span className="bg-ui-bg-subtle-hover shadow-borders-base flex size-6 items-center justify-center rounded-full">
                <Icon className="size-3.5" stroke={1.75} aria-hidden />
              </span>
              {t(`pills.${key}`)}
            </li>
          ))}
        </ul>
      </div>
      {isSignup && (
        <img
          src={AUTH_HERO_APP_PREVIEW}
          alt=""
          className="absolute top-[290px] left-11 w-[900px] max-w-none rounded-xl shadow-[0_20px_50px_rgba(90,20,0,0.25)]"
        />
      )}
    </div>
  );
}

export { AuthHero };
