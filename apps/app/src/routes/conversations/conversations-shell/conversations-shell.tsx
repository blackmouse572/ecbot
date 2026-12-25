import { clx } from "@medusajs/ui";
import { useAtomValue } from "jotai";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Suspense, useRef } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useParams } from "react-router-dom";
import { useElementWidth } from "@/hooks/use-element-width";
import { EASE_DRAWER } from "@/libs/motion";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ConversationList } from "../conversation-list/conversation-list";
import { FILTER_COLUMN_WIDTH_PX, SMALL_SCREEN_QUERY } from "../constants";
import { FilterColumn } from "../conversation-filters/filter-column";
import { useRememberedFilters } from "../conversation-filters/use-remembered-filters";
import { filterColumnOpenAtom } from "../state";
import { ConversationDetailSkeleton } from "../conversation-detail/conversation-detail-skeleton";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@repo/ui/components";
import { LIST_DEFAULT_SIZE, LIST_MAX_SIZE, listMinSize } from "./list-min-size";

export function ConversationsShell() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const isSmallScreen = useMediaQuery(SMALL_SCREEN_QUERY);
  const containerRef = useRef<HTMLDivElement>(null);
  const minSize = listMinSize(useElementWidth(containerRef));
  const columnOpen = useAtomValue(filterColumnOpenAtom);
  const restoreSearch = useRememberedFilters();
  const reduceMotion = useReducedMotion();

  // Last visit's filters go into the URL before the list reads it.
  if (restoreSearch !== null) {
    return <Navigate replace to={{ search: restoreSearch }} />;
  }

  const thread = (
    // Desktop: the chat (and the customer column) float as white sheets on
    // the grey ground, an 8px gap from each edge (Doop 03d).
    <main
      className={clx(
        "flex h-full flex-col overflow-hidden",
        // pl-0.5: room for the sheet's left ring inside the clip.
        !isSmallScreen && "py-2 pl-0.5 pr-2",
      )}
    >
      <Suspense fallback={<ConversationDetailSkeleton />}>
        <Outlet />
      </Suspense>
    </main>
  );

  const list = (
    <aside className="bg-ui-bg-subtle flex h-full flex-col">
      <ConversationList />
    </aside>
  );

  return (
    <>
      <Helmet>
        <title>{t("conversations.title")} - Ecbot</title>
      </Helmet>
      <div
        data-full-bleed
        className="bg-ui-bg-subtle flex h-[calc(100dvh-57px-var(--tab-bar-h,0px))] w-full overflow-hidden"
      >
        {/* Lọc nhanh, Kênh and Agent from lg up; narrower windows pick the
            same from the list's chips. */}
        <AnimatePresence initial={false}>
          {!isSmallScreen && columnOpen && (
            // Opens and folds by sliding its width; the list follows.
            <motion.div
              key="filter-column"
              className="border-ui-border-base hidden shrink-0 overflow-hidden border-r lg:flex"
              initial={reduceMotion ? { opacity: 0 } : { width: 0 }}
              animate={
                reduceMotion
                  ? { opacity: 1 }
                  : { width: FILTER_COLUMN_WIDTH_PX }
              }
              exit={reduceMotion ? { opacity: 0 } : { width: 0 }}
              transition={{
                duration: reduceMotion ? 0.12 : 0.22,
                ease: EASE_DRAWER,
              }}
            >
              <FilterColumn />
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={containerRef} className="h-full min-w-0 flex-1">
          {isSmallScreen ? (
            // Small screens stack like a mobile app: the list, or the open thread.
            id ? (
              thread
            ) : (
              list
            )
          ) : (
            <ResizablePanelGroup
              direction="horizontal"
              autoSaveId="conversations:shell"
              // The handle is z-indexed; isolate it so drawers and their scrim cover it.
              className="isolate"
            >
              <ResizablePanel
                id="conversation-list"
                order={1}
                defaultSize={Math.max(LIST_DEFAULT_SIZE, minSize)}
                minSize={minSize}
                maxSize={LIST_MAX_SIZE}
              >
                {list}
              </ResizablePanel>
              <ResizableHandle
                withHandle
                // A gap of ground before the chat sheet, not a line.
                className="w-2 bg-transparent hover:bg-transparent data-[resize-handle-state=drag]:bg-transparent"
              />
              <ResizablePanel id="conversation-main" order={2} defaultSize={76}>
                {thread}
              </ResizablePanel>
            </ResizablePanelGroup>
          )}
        </div>
      </div>
    </>
  );
}
