import { clx } from "@medusajs/ui";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@repo/ui/components";
import { useReducedMotion } from "motion/react";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type FC,
  type ReactNode,
} from "react";

import {
  CUSTOMER_PANEL_DEFAULT_SIZE,
  CUSTOMER_PANEL_SLIDE_MS,
} from "../constants";

type Props = {
  open: boolean;
  /** The member folded or unfolded the panel by dragging it. */
  onToggle: () => void;
  thread: ReactNode;
  panel: ReactNode;
  /** The thin rail shown beside the chat while the panel is folded. */
  rail: ReactNode;
};

/** Desktop: the chat and the customer column as two white sheets on the grey
 * ground (Doop 03d), split by a resizable gap. Folding slides the customer
 * column away instead of swapping the layout at once. */
export const CustomerSplit: FC<Props> = ({
  open,
  onToggle,
  thread,
  panel,
  rail,
}) => {
  const panelRef = useRef<ComponentRef<typeof ResizablePanel>>(null);
  const reduceMotion = useReducedMotion();
  const [dragging, setDragging] = useState(false);
  // While it slides, the column keeps its open content at a fixed width, so
  // the text is clipped rather than squeezed into new lines.
  const [sliding, setSliding] = useState(false);
  // The first paint takes the remembered state without a slide.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const handle = panelRef.current;
    if (!handle || handle.isExpanded() === open) return;
    setSliding(true);
    if (open) handle.expand(CUSTOMER_PANEL_DEFAULT_SIZE);
    else handle.collapse();
    const timer = setTimeout(() => setSliding(false), CUSTOMER_PANEL_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [open]);

  // Sliding is a flex-grow transition: off while dragging, so the gap follows
  // the pointer.
  const slide =
    ready &&
    !dragging &&
    !reduceMotion &&
    "ease-drawer transition-[flex-grow] duration-200";
  const showPanel = open || sliding;

  return (
    <div className="flex flex-1 overflow-hidden">
      <ResizablePanelGroup
        direction="horizontal"
        autoSaveId="conversations:detail"
        // The handle is z-indexed; isolate it so drawers and their scrim cover it.
        className="isolate min-w-0 flex-1"
      >
        <ResizablePanel
          id="thread"
          order={1}
          defaultSize={open ? 100 - CUSTOMER_PANEL_DEFAULT_SIZE : 100}
          minSize={45}
          className={clx(slide)}
        >
          {thread}
        </ResizablePanel>
        <ResizableHandle
          withHandle
          disabled={!open}
          onDragging={setDragging}
          className={clx(
            "w-2 bg-transparent hover:bg-transparent data-[resize-handle-state=drag]:bg-transparent",
            !showPanel && "hidden",
          )}
        />
        <ResizablePanel
          id="customer"
          order={2}
          ref={panelRef}
          defaultSize={open ? CUSTOMER_PANEL_DEFAULT_SIZE : 0}
          minSize={20}
          maxSize={45}
          collapsible
          collapsedSize={0}
          // Dragged below its smallest size: it folds, and the choice is kept.
          onCollapse={() => open && !sliding && onToggle()}
          onExpand={() => !open && !sliding && onToggle()}
          className={clx(slide)}
        >
          {showPanel && (
            <div
              className={clx("h-full", sliding && "min-w-[280px]")}
              aria-hidden={!open || undefined}
            >
              {panel}
            </div>
          )}
        </ResizablePanel>
      </ResizablePanelGroup>
      {!open && rail}
    </div>
  );
};
