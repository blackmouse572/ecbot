import type { ToolRunResponseDto } from "@/hooks/api/tools";
import { Button, Drawer, Text } from "@medusajs/ui";
import { ListSkeleton, NoRecords } from "@repo/ui/common-components";
import { ScrollArea } from "@repo/ui/components";
import { IconRefresh, IconTool } from "@tabler/icons-react";
import { Accordion } from "radix-ui";
import { useCallback, useRef, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ToolRunItem } from "./tool-run-item";

/** What the drawer needs from a paged run query (`useChatbotToolRuns`,
 * `useInfiniteToolRuns`). */
export type ToolRunsQuery = {
  runs: ToolRunResponseDto[];
  total: number;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
  refetch: () => unknown;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** One line over the list, e.g. "Các lần agent này gọi công cụ". */
  subtitle: string;
  query: ToolRunsQuery;
  /** Each row's name: the tool on an agent's list, the agent on a tool's. */
  rowTitle: (run: ToolRunResponseDto) => ReactNode;
  /** The run the drawer opens on, already expanded. */
  openRunId?: string;
};

/** Tool runs, newest first, in a full-height drawer that loads more as it
 * scrolls. Used by the agent page and the tool page. */
export const ToolRunsDrawer: FC<Props> = ({
  open,
  onOpenChange,
  title,
  subtitle,
  query,
  rowTitle,
  openRunId,
}) => {
  const { t } = useTranslation();
  const observer = useRef<IntersectionObserver | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  // The sentinel sits under the last row; reaching it loads the next page.
  const sentinel = useCallback(
    (node: HTMLDivElement | null) => {
      observer.current?.disconnect();
      if (!node || !hasNextPage || isFetchingNextPage) return;
      observer.current = new IntersectionObserver((entries) => {
        if (entries[0]?.isIntersecting) fetchNextPage();
      });
      observer.current.observe(node);
    },
    [hasNextPage, isFetchingNextPage, fetchNextPage],
  );

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>{title}</Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
          <div className="flex items-center justify-between gap-x-4 border-b px-6 py-3">
            <Text size="small" className="text-ui-fg-subtle min-w-0">
              {query.total > 0
                ? t("tools.invocations.count", { count: query.total })
                : subtitle}
            </Text>
            <Button
              size="small"
              variant="secondary"
              className="shrink-0"
              onClick={() => query.refetch()}
              isLoading={query.isFetching && !query.isFetchingNextPage}
            >
              <IconRefresh size={14} />
              {t("tools.invocations.refresh")}
            </Button>
          </div>
          {query.isLoading ? (
            <ListSkeleton label={t("general.loading")} className="px-6 py-4" />
          ) : query.isError ? (
            <Text size="small" className="text-ui-fg-error px-6 py-4">
              {t("tools.invocations.failed")}
            </Text>
          ) : query.runs.length === 0 ? (
            <NoRecords
              title={t("tools.invocations.emptyTitle")}
              message={t("tools.invocations.empty")}
              icon={<IconTool />}
            />
          ) : (
            <ScrollArea className="min-h-0 flex-1">
              <Accordion.Root
                type="multiple"
                defaultValue={openRunId ? [openRunId] : []}
                className="divide-y border-b"
              >
                {query.runs.map((run) => (
                  <ToolRunItem
                    key={run.id}
                    run={run}
                    title={rowTitle(run)}
                    focused={run.id === openRunId}
                  />
                ))}
              </Accordion.Root>
              {hasNextPage && (
                <div ref={sentinel} className="px-6 py-3">
                  <Text size="small" className="text-ui-fg-muted">
                    {t("general.loading")}
                  </Text>
                </div>
              )}
            </ScrollArea>
          )}
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  );
};
