import { clx } from "@medusajs/ui";
import { ScrollArea as ScrollAreaPrimitive } from "radix-ui";

export function ScrollArea({
  className,
  children,
  scrollFade = false,
  scrollbarGutter = false,
  viewportClassName,
  viewportRef,
  onViewportScroll,
  ...props
}: ScrollAreaPrimitive.ScrollAreaProps & {
  scrollFade?: boolean;
  scrollbarGutter?: boolean;
  /** Extra classes for the viewport, e.g. `[&>div]:!h-full` to let content fill the height. */
  viewportClassName?: string;
  /**
   * The viewport is the element that scrolls, not the root. Callers that
   * measure scroll edges or read scroll position need this ref.
   */
  viewportRef?: React.Ref<HTMLDivElement>;
  onViewportScroll?: React.UIEventHandler<HTMLDivElement>;
}): React.ReactElement {
  return (
    <ScrollAreaPrimitive.Root
      className={clx("size-full min-h-0", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        onScroll={onViewportScroll}
        className={clx(
          // Radix wraps the viewport's children in its own shrink-to-fit div
          // (`min-width:100%;display:table`); force it back to a normal
          // block so percentage-width content resolves against the
          // viewport instead of that inflated wrapper (same fix as
          // MessageScrollerViewport). Every current caller renders
          // width-dependent content, so this is on by default.
          "h-full rounded-[inherit] outline-none transition-shadows focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-slate-200 data-has-overflow-y:overscroll-y-contain data-has-overflow-x:overscroll-x-contain [&>div]:!block [&>div]:!min-w-0 [&>div]:!w-full",
          scrollFade &&
            "mask-t-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-y-start)))] mask-b-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-y-end)))] mask-l-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-x-start)))] mask-r-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-x-end)))] [--fade-size:1.5rem]",
          scrollbarGutter &&
            "data-has-overflow-y:pe-2.5 data-has-overflow-x:pb-2.5",
          viewportClassName,
        )}
        data-slot="scroll-area-viewport"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar orientation="vertical" />
      <ScrollBar orientation="horizontal" />
      <ScrollAreaPrimitive.Corner data-slot="scroll-area-corner" />
    </ScrollAreaPrimitive.Root>
  );
}
export function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.ScrollAreaScrollbarProps): React.ReactElement {
  return (
    <ScrollAreaPrimitive.Scrollbar
      className={clx(
        "m-1 flex opacity-0 transition-opacity delay-300 data-[orientation=horizontal]:h-1.5 data-[orientation=vertical]:w-1.5 data-[orientation=horizontal]:flex-col data-hovering:opacity-100 data-scrolling:opacity-100 data-hovering:delay-0 data-scrolling:delay-0 data-hovering:duration-100 data-scrolling:duration-100",
        className,
      )}
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        className="relative flex-1 rounded-full bg-ui-fg-base/20"
        data-slot="scroll-area-thumb"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}
export { ScrollAreaPrimitive };
