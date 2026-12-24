import { ScrollEdgeBlur } from "@/components/layout/main-layout/scroll-edge-blur";
import { ScrollArea } from "@repo/ui/components";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FC, ReactNode } from "react";

/** A row that scrolls sideways on narrow screens, with a soft blur on the
 * side that still has content hidden, like the sidebar. */
export const ScrollShadowRow: FC<{ children: ReactNode }> = ({ children }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const { scrollLeft, scrollWidth, clientWidth } = viewport;
    setEdges({
      start: scrollLeft > 1,
      end: scrollLeft + clientWidth < scrollWidth - 1,
    });
  }, []);

  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (viewportRef.current) observer.observe(viewportRef.current);
    return () => observer.disconnect();
  }, [measure]);

  return (
    // `isolate` keeps the z-10 blur bands from painting over a modal. -m/p:
    // the scroll area runs 2px wider, so the children's rings fit inside it.
    <div className="relative isolate -m-0.5 min-w-0">
      <ScrollArea viewportRef={viewportRef} onViewportScroll={measure}>
        <div className="w-max min-w-full p-0.5">{children}</div>
      </ScrollArea>
      <ScrollEdgeBlur
        side="left"
        visible={edges.start}
        className="z-10"
        testId="row-shadow-left"
      />
      <ScrollEdgeBlur
        side="right"
        visible={edges.end}
        className="z-10"
        testId="row-shadow-right"
      />
    </div>
  );
};
