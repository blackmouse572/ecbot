import { ScrollArea } from "@repo/ui/components";
import { clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { ScrollEdgeBlur } from "@/components/layout/main-layout/scroll-edge-blur";
import { useScrollEdges } from "@/hooks/use-scroll-edges";

interface ChangelogScrollProps {
  children: ReactNode;
  className?: string;
}

/** The entry list's scroller: the sidebar's thin scrollbar and edge fades. */
export const ChangelogScroll: FC<ChangelogScrollProps> = ({
  children,
  className,
}) => {
  const edges = useScrollEdges(null);
  return (
    // A flex chain down to the viewport: the dialog and sheet only cap their
    // height (max-h), so a percentage height would never resolve and the
    // list would run under the footer.
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ScrollArea
        className="flex h-auto flex-1 flex-col"
        viewportClassName="h-auto min-h-0 flex-1"
        viewportRef={edges.ref}
        onViewportScroll={edges.onScroll}
      >
        <div className={className}>{children}</div>
      </ScrollArea>
      {(["top", "bottom"] as const).map((side) => (
        <ScrollEdgeBlur
          key={side}
          side={side}
          visible={edges[side]}
          fadeFrom="from-ui-bg-base"
          testId={`changelog-shadow-${side}`}
          className={clx("h-12", side === "top" ? "top-0" : "bottom-0")}
        />
      ))}
    </div>
  );
};
