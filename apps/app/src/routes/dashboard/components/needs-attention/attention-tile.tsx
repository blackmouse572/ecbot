import { Dither, type DitherTone } from "@/components/common/dither/dither";
import { SubtleNumber } from "@/components/common/subtle-number/subtle-number";
import { Button, Heading, clx } from "@medusajs/ui";
import type { Icon } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";

export type TileTone = "red" | "orange" | "green" | "blue" | "purple";

const ICON_TONE: Record<TileTone, string> = {
  red: "bg-ui-tag-red-bg text-ui-tag-red-icon",
  orange: "bg-ui-tag-orange-bg text-ui-tag-orange-icon",
  green: "bg-ui-tag-green-bg text-ui-tag-green-icon",
  blue: "bg-ui-tag-blue-bg text-ui-tag-blue-icon",
  purple: "bg-ui-tag-purple-bg text-ui-tag-purple-icon",
};

/** Only a stopped bot (red) or waiting customers (orange) colour the count. */
const COUNT_TONE: Partial<Record<TileTone, string>> = {
  red: "text-ui-fg-error",
  orange: "text-ui-tag-orange-text",
};

type Props = {
  icon: Icon;
  tone: TileTone;
  title: string;
  count: number;
  action?: { label: string; to: string };
  /** Marks a tile whose work stops customers getting answers. */
  dither?: DitherTone;
  className?: string;
  children?: ReactNode;
};

/** One kind of work in "Cần bạn xử lý": its name, a big count, what it is
 * about, and the button that opens the place to do it. */
export const AttentionTile: FC<Props> = ({
  icon: TileIcon,
  tone,
  title,
  count,
  action,
  dither,
  className,
  children,
}) => (
  <section
    className={clx(
      "bg-ui-bg-base relative isolate flex flex-col items-start gap-y-2 px-4 py-3",
      className,
    )}
  >
    {dither && (
      <>
        <Dither
          tone={dither}
          cy="100%"
          rx={300}
          ry={120}
          className="max-sm:hidden"
        />
        <Dither
          tone={dither}
          cy="100%"
          rx={220}
          ry={121}
          className="sm:hidden"
        />
      </>
    )}
    <div className="flex w-full items-center justify-between gap-x-2">
      <div className="flex min-w-0 items-center gap-x-2">
        <span
          className={clx(
            "flex size-6 shrink-0 items-center justify-center rounded-md",
            ICON_TONE[tone],
          )}
        >
          <TileIcon size={16} stroke={1.5} aria-hidden />
        </span>
        <Heading level="h3" className="truncate">
          {title}
        </Heading>
      </div>
      <SubtleNumber
        value={count}
        className={clx(
          "text-2xl font-medium",
          COUNT_TONE[tone] ?? "text-ui-fg-base",
        )}
      />
    </div>
    <div className="relative flex w-full flex-col items-start gap-y-2">
      {children}
    </div>
    {action && (
      <Button size="small" variant="secondary" asChild className="relative">
        <Link to={action.to}>{action.label}</Link>
      </Button>
    )}
  </section>
);
