import { MarketingStageBadge } from "@/components/customer-marketing";
import { StackedDrawer } from "@/components/modals/stacked-drawer";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import {
  useMarketingAudienceCustomers,
  type MarketingAudienceCustomersRequestDto,
  type MarketingAudiencePreviewResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { ConversationsCell } from "@/routes/customers/customer-list/components/customer-list-table/components/conversations-cell";
import {
  Button,
  clx,
  createDataTableColumnHelper,
  createDataTableFilterHelper,
  DataTable,
  Text,
  useDataTable,
  type DataTableFilteringState,
  type DataTablePaginationState,
  type DataTableRowSelectionState,
} from "@medusajs/ui";
import type { CustomerGetResponseDto } from "@repo/client";
import { useMemo, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_SEND_CUSTOMERS_PAGE_SIZE } from "../../constants";
import type { CustomerPick } from "../../types";

export const SEND_CUSTOMERS_DRAWER = "send-customers";

type Platform =
  MarketingAudiencePreviewResponseDto["channels"][number]["platform"];

type SendCustomersDrawerProps = {
  /** A preset, or conditions: who the send reaches before any unticking. */
  audience: Pick<
    MarketingAudienceCustomersRequestDto,
    "preset" | "match" | "conditions"
  >;
  /** The channel chip that opened the drawer. */
  platform?: Platform;
  channels: MarketingAudiencePreviewResponseDto["channels"];
  /** Everyone the send reaches before any ticking, for the banner. */
  total: number;
  pick: CustomerPick;
  onPickChange: (pick: CustomerPick) => void;
};

const columnHelper = createDataTableColumnHelper<CustomerGetResponseDto>();
const filterHelper = createDataTableFilterHelper<CustomerGetResponseDto>();

/**
 * Who a send reaches, channel by channel. Every customer starts ticked;
 * unticking one leaves them out of this send, and of its daily runs. After
 * Bỏ chọn tất cả, only the customers ticked again get it.
 */
export const SendCustomersDrawer: FC<SendCustomersDrawerProps> = (props) => (
  <StackedDrawer id={SEND_CUSTOMERS_DRAWER}>
    <StackedDrawer.Content>
      {/* The content unmounts on close, so each opening starts on its chip. */}
      <SendCustomersTable {...props} />
    </StackedDrawer.Content>
  </StackedDrawer>
);

const SendCustomersTable: FC<SendCustomersDrawerProps> = ({
  audience,
  platform,
  channels,
  total,
  pick,
  onPickChange,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { workspaceSlug } = useWorkspaceParams();
  // Unticking can empty a channel out of the preview; keep it filterable.
  const [options] = useState(channels);

  const [search, setSearch] = useState("");

  const [filtering, setFiltering] = useState<DataTableFilteringState>(
    platform ? { channels: platform } : {},
  );

  const [pagination, setPagination] = useState<DataTablePaginationState>({
    pageIndex: 0,
    pageSize: MARKETING_SEND_CUSTOMERS_PAGE_SIZE,
  });

  // SAFETY: the channel filter's options are the preview's platforms.
  const channel = filtering.channels as Platform | undefined;

  const { customers, count, isLoading, isError } =
    useMarketingAudienceCustomers(
      workspaceSlug,
      { ...audience, platform: channel, search: search.trim() || undefined },
      {
        page: pagination.pageIndex + 1,
        perPage: MARKETING_SEND_CUSTOMERS_PAGE_SIZE,
      },
    );

  // Unticked ones while everyone is in; after Bỏ chọn tất cả, ticked ones.
  const marked = useMemo(() => new Set(pick.only ?? pick.excluded), [pick]);

  const rowSelection = useMemo(
    (): DataTableRowSelectionState =>
      Object.fromEntries(
        customers.map((c) => [
          c.id,
          pick.only ? marked.has(c.id) : !marked.has(c.id),
        ]),
      ),
    [customers, marked, pick.only],
  );

  const columns = useMemo(
    () => [
      columnHelper.select(),
      columnHelper.accessor("name", {
        header: t("fields.name"),
        cell: ({ getValue }) => {
          const name = getValue();

          return (
            <Text
              size="small"
              leading="compact"
              className={clx("truncate", !name && "text-ui-fg-muted")}
            >
              {name || t("customers.list.unnamed")}
            </Text>
          );
        },
      }),
      // Phone and email tell apart customers who share a name.
      columnHelper.accessor("phone", {
        header: t("customers.list.phone"),
        cell: ({ getValue }) => getValue() || "-",
      }),
      columnHelper.accessor("email", {
        header: t("fields.email"),
        cell: ({ getValue }) => getValue() || "-",
      }),
      columnHelper.display({
        id: "stage",
        header: t("customers.list.stage"),
        cell: ({ row }) =>
          row.original.marketing ? (
            <MarketingStageBadge
              stage={row.original.marketing.stage}
              dormant={row.original.marketing.dormant}
            />
          ) : null,
      }),
      columnHelper.display({
        id: "conversations",
        header: t("customers.list.conversations"),
        cell: ({ row }) => (
          <ConversationsCell
            conversationCount={row.original.conversationCount ?? 0}
            channels={row.original.channels ?? []}
          />
        ),
      }),
    ],
    [t],
  );

  const filters = useMemo(
    () => [
      filterHelper.accessor("channels", {
        label: t("marketing.send.customers.channel"),
        type: "radio",
        options: options.map((c) => ({
          label: channelOf(c.platform).label,
          value: c.platform,
        })),
      }),
    ],
    [t, options],
  );

  const toFirstPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));

  const table = useDataTable({
    data: customers,
    columns,
    getRowId: (row) => row.id,
    rowCount: count,
    isLoading,
    filters,
    filtering: {
      state: filtering,
      onFilteringChange: (state) => {
        setFiltering(state);
        toFirstPage();
      },
    },
    search: {
      state: search,
      onSearchChange: (value) => {
        setSearch(value);
        toFirstPage();
      },
    },
    pagination: { state: pagination, onPaginationChange: setPagination },
    rowSelection: {
      state: rowSelection,
      // Only this page's rows change; who was marked on others stays.
      onRowSelectionChange: (state) => {
        const next = new Set(marked);

        for (const { id } of customers) {
          if (Boolean(state[id]) === Boolean(pick.only)) next.add(id);
          else next.delete(id);
        }

        onPickChange(
          pick.only
            ? { excluded: [], only: [...next] }
            : { excluded: [...next], only: null },
        );
      },
    },
  });

  return (
    <>
      <StackedDrawer.Header>
        <StackedDrawer.Title>
          {t("marketing.send.customers.title")}
        </StackedDrawer.Title>
        <StackedDrawer.Description className="sr-only">
          {t("marketing.send.customers.description")}
        </StackedDrawer.Description>
      </StackedDrawer.Header>
      <StackedDrawer.Body className="flex flex-col overflow-y-auto p-0">
        {isError ? (
          <Text size="small" className="text-ui-fg-error px-6 py-4">
            {t("marketing.send.audience.error")}
          </Text>
        ) : (
          <DataTable instance={table}>
            <DataTable.Toolbar
              className="flex items-center justify-between gap-2 px-4 pt-4"
              translations={{ clearAll: t("actions.clearAll") }}
            >
              <DataTable.FilterMenu tooltip={t("filters.addFilter")} />
              <DataTable.Search
                placeholder={t("marketing.send.customers.search")}
              />
            </DataTable.Toolbar>
            {/* Like Gmail: who gets it, and one button that flips it for everyone. */}
            <div className="bg-ui-bg-subtle shadow-borders-base mx-4 mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-3 py-2">
              <Text size="small">
                {pick.only
                  ? t("marketing.send.customers.bannerOnly", {
                      count: pick.only.length,
                    })
                  : pick.excluded.length > 0
                    ? t("marketing.send.customers.bannerExcept", {
                        count: pick.excluded.length,
                        value: f.number(total),
                      })
                    : t("marketing.send.customers.bannerAll", {
                        value: f.number(total),
                      })}
              </Text>
              <Button
                size="small"
                variant="transparent"
                className="text-ui-fg-interactive -mx-2"
                onClick={() =>
                  onPickChange(
                    pick.only || pick.excluded.length > 0
                      ? { excluded: [], only: null }
                      : { excluded: [], only: [] },
                  )
                }
              >
                {pick.only
                  ? t("marketing.send.customers.tickAll", {
                      value: f.number(total),
                    })
                  : pick.excluded.length > 0
                    ? t("marketing.send.audience.tickAll")
                    : t("marketing.send.customers.untickAll")}
              </Button>
            </div>
            <DataTable.Table
              emptyState={{
                empty: { heading: t("marketing.send.customers.empty") },
                filtered: { heading: t("marketing.send.customers.empty") },
              }}
            />
            <DataTable.Pagination
              translations={{
                of: t("general.of"),
                results: t("general.results"),
                pages: t("general.pages"),
                prev: t("general.prev"),
                next: t("general.next"),
              }}
            />
          </DataTable>
        )}
      </StackedDrawer.Body>
      <StackedDrawer.Footer>
        <StackedDrawer.Close asChild>
          <Button size="small">{t("actions.done")}</Button>
        </StackedDrawer.Close>
      </StackedDrawer.Footer>
    </>
  );
};
