import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { ARRIVAL_KIND_STYLE, type ArrivalKind } from "./constants";

type Props = {
  kind: ArrivalKind;
  /** The ad's picture, shown instead of the icon when there is one. */
  photoUrl?: string;
  size?: "small" | "base";
};

/** The kind's icon on its tag colour, or the ad's picture. */
export const ArrivalIcon: FC<Props> = ({ kind, photoUrl, size = "base" }) => {
  const { icon: Icon, className } = ARRIVAL_KIND_STYLE[kind];
  const box = size === "small" ? "size-5 rounded" : "size-9 rounded-md";

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt=""
        className={clx(box, "shrink-0 object-cover")}
        loading="lazy"
      />
    );
  }

  return (
    <span
      aria-hidden
      className={clx(
        box,
        className,
        "flex shrink-0 items-center justify-center",
      )}
    >
      <Icon size={size === "small" ? 12 : 16} stroke={1.75} />
    </span>
  );
};
