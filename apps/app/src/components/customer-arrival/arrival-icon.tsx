import { clx } from "@medusajs/ui";
import { IconAvatar } from "@repo/ui/common-components";
import type { FC } from "react";
import { ARRIVAL_KIND_STYLE, type ArrivalKind } from "./constants";

type Props = {
  kind: ArrivalKind;
  /** The ad's picture, shown instead of the icon when there is one. */
  photoUrl?: string;
  size?: "small" | "large";
};

/** The kind's icon in its tag colour, or the ad's picture, in an icon box. */
export const ArrivalIcon: FC<Props> = ({ kind, photoUrl, size = "large" }) => {
  const { icon: Icon, className } = ARRIVAL_KIND_STYLE[kind];

  return (
    <IconAvatar size={size} className="overflow-hidden">
      {photoUrl ? (
        <img
          src={photoUrl}
          alt=""
          className="size-full object-cover"
          loading="lazy"
        />
      ) : (
        <div
          aria-hidden
          className={clx(
            "flex size-full items-center justify-center",
            className,
          )}
        >
          <Icon size={size === "small" ? 14 : 16} stroke={1.75} />
        </div>
      )}
    </IconAvatar>
  );
};
