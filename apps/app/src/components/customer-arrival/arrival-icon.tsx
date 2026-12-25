import { clx } from "@medusajs/ui";
import { IconAvatar } from "@repo/ui/common-components";
import type { FC } from "react";
import { ARRIVAL_KIND_STYLE, type ArrivalKind } from "./constants";

type Props = {
  kind: ArrivalKind;
  /** The ad's picture, shown instead of the icon when there is one. */
  photoUrl?: string;
};

/** The kind's icon in its tag colour, or the ad's picture, in an icon box. */
export const ArrivalIcon: FC<Props> = ({ kind, photoUrl }) => {
  const { icon: Icon, className } = ARRIVAL_KIND_STYLE[kind];

  return (
    <IconAvatar size="large" className="overflow-hidden">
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
          <Icon size={16} stroke={1.75} />
        </div>
      )}
    </IconAvatar>
  );
};
