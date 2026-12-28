import { Dither } from "@/components/common/dither/dither";
import {
  useDisableToolOnChatbot,
  useGetTool,
  useListChatbotTools,
  useToolLogo,
  useUpdateEnabledActions,
  type ChatbotToolListItem,
} from "@/hooks/api/tools";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ToolLogo } from "@/routes/tools/components/tool-logo";
import { TOOL_STATUS_COLOR } from "@/routes/tools/constants";
import { useRetryToolAuth } from "@/routes/tools/hooks/use-retry-tool-auth";
import { ChatbotSectionHeader } from "../chatbot-details/components/chatbot-section-header";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  clx,
  Container,
  IconButton,
  StatusBadge,
  Text,
  toast,
} from "@medusajs/ui";
import { ActionMenu, NoRecords } from "@repo/ui/common-components";
import { Accordion } from "@repo/ui/components";
import { IconTool, IconTrash } from "@tabler/icons-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ROUTES } from "@/routes/constants";
import { withOriginAgent } from "@/utils/origin-agent";
import { ChatbotToolAddDrawer } from "./chatbot-tool-add-drawer";
import { ChevronDown, PlusMini } from "@medusajs/icons";
import { McpActionCost } from "./mcp-action-cost";
import {
  defaultEnabledActions,
  enabledActionsPromptTokens,
  isActionEnabled,
} from "./mcp-action-state";
import { ListSkeleton } from "@repo/ui/common-components";
import { MCP_HEAVY_PROMPT_TOKENS } from "../constants";

type ChatbotToolsTabProps = {
  chatbotId: string;
  workspace: string;
  /** Opens the agent's recent tool runs. */
  onOpenInvocations: () => void;
};

/** The tools this agent can use, each with its logo, state and fix. */
export function ChatbotToolsTab({
  chatbotId,
  workspace,
  onOpenInvocations,
}: ChatbotToolsTabProps) {
  const { t, i18n } = useTranslation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { tools, isLoading, isError } = useListChatbotTools(
    workspace,
    chatbotId,
  );
  // Every action the agent has on is sent with each message: many slow its answers.
  const promptTokens = tools.reduce((sum, tool) => sum + tool.promptTokens, 0);

  let body: React.ReactNode;
  if (isError) {
    body = (
      <div className="px-6 py-10 text-center">
        <Text size="small" className="text-ui-fg-subtle">
          {t("tools.chatbotTab.loadError")}
        </Text>
      </div>
    );
  } else if (isLoading) {
    body = <ListSkeleton label={t("general.loading")} className="px-6 py-4" />;
  } else if (!tools || tools.length === 0) {
    body = (
      <NoRecords
        title={t("tools.chatbotTab.empty.title")}
        message={t("tools.chatbotTab.empty.description")}
        action={{
          to: withOriginAgent(`/${workspace}/${ROUTES.Tools}/new`, chatbotId),
          label: t("actions.createNew"),
        }}
        icon={<IconTool />}
      />
    );
  } else {
    body = (
      <>
        {promptTokens > MCP_HEAVY_PROMPT_TOKENS && (
          <div className="animate-reveal px-6 py-4 max-sm:px-4">
            <Alert variant="warning">
              {t("tools.chatbotTab.slowAll", {
                count: promptTokens.toLocaleString(i18n.language),
              })}
            </Alert>
          </div>
        )}
        <ul className="divide-y">
          {tools.map((tool) => (
            <ChatbotToolRow
              key={tool.id}
              tool={tool}
              chatbotId={chatbotId}
              workspace={workspace}
            />
          ))}
        </ul>
      </>
    );
  }

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader
        title={
          <>
            {t("tools.chatbotTab.title")}{" "}
            {!isLoading && !isError && (
              <span className="text-ui-fg-muted tabular-nums">
                {tools.length}
              </span>
            )}
          </>
        }
        actions={
          <>
            {/* Runs are kept per agent, so they outlive the tools linked now. */}
            <Button
              size="small"
              variant="transparent"
              onClick={onOpenInvocations}
            >
              {t("tools.invocations.title")}
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => setDrawerOpen(true)}
            >
              <PlusMini />
              {t("actions.add")}
            </Button>
          </>
        }
      />
      {body}
      <ChatbotToolAddDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chatbotId={chatbotId}
        workspace={workspace}
        enabledToolIds={tools.map((tool) => tool.id)}
      />
    </Container>
  );
}

type ChatbotToolRowProps = {
  tool: ChatbotToolListItem;
  chatbotId: string;
  workspace: string;
};

function ChatbotToolRow({ tool, chatbotId, workspace }: ChatbotToolRowProps) {
  const { t } = useTranslation();
  const { disableToolOnChatbot, isPending: isDisabling } =
    useDisableToolOnChatbot(workspace, chatbotId);
  const { logo, isLoading: isLogoLoading } = useToolLogo(workspace, {
    source: tool.toolkit ? { toolkit: tool.toolkit } : undefined,
  });
  const { retry, isPending: isRetrying } = useRetryToolAuth();
  const needsAuth = tool.status === "NEEDS_REAUTH";
  // A phone puts the state under the name (in place of the description),
  // folds Remove into ⋯ and puts the sign-in fix on its own line (Doop 02f).
  const isPhone = useMediaQuery(PHONE_QUERY);

  const handleRemove = async () => {
    try {
      await disableToolOnChatbot(tool.id);
      toast.success(t("tools.chatbotTab.removeSuccess"));
    } catch {
      toast.error(t("tools.chatbotTab.removeError"));
    }
  };

  const isMcp = tool.kind === "MCP";
  const statusKey = tool.status.toLowerCase().replace(/_/g, "");

  const statusBadge = (
    <StatusBadge
      color={TOOL_STATUS_COLOR[tool.status] ?? "grey"}
      className="w-fit whitespace-nowrap"
    >
      {t(`tools.list.filters.statusOptions.${statusKey}`)}
    </StatusBadge>
  );

  const rowContent = (
    <>
      <ToolLogo name={tool.name} logo={logo} isLoading={isLogoLoading} />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-x-2">
          <Link
            to={`/${workspace}/tools/${tool.id}`}
            className="min-w-0 hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            <Text size="small" weight="plus" className="truncate">
              {tool.name}
            </Text>
          </Link>
          <Badge size="2xsmall" color={isMcp ? "purple" : "blue"}>
            {tool.kind}
          </Badge>
          {tool.promptTokens > MCP_HEAVY_PROMPT_TOKENS && (
            <Badge
              size="2xsmall"
              color="orange"
              className="animate-reveal shrink-0 whitespace-nowrap"
            >
              {t("tools.chatbotTab.slow")}
            </Badge>
          )}
        </div>
        {isPhone
          ? statusBadge
          : tool.description && (
              <Text size="xsmall" className="text-ui-fg-subtle truncate">
                {tool.description}
              </Text>
            )}
      </div>
      <div className="min-w-0 flex-1 max-sm:hidden" />
    </>
  );

  const reauthButton = needsAuth && (
    <Button
      size="small"
      variant="secondary"
      isLoading={isRetrying}
      onClick={(e) => {
        e.stopPropagation();
        retry(tool.id);
      }}
    >
      {t("tools.chatbotTab.reauth")}
    </Button>
  );

  const controls = (
    <div className="relative flex shrink-0 items-center gap-x-2">
      {!isPhone && reauthButton}
      {!isPhone && statusBadge}
      {isPhone ? (
        <ActionMenu
          groups={[
            {
              actions: [
                {
                  icon: <IconTrash size={16} />,
                  label: t("actions.unlink"),
                  onClick: handleRemove,
                },
              ],
            },
          ]}
        />
      ) : (
        <IconButton
          variant="transparent"
          size="small"
          aria-label={t("actions.unlink")}
          onClick={(e) => {
            e.stopPropagation();
            handleRemove();
          }}
          isLoading={isDisabling}
          disabled={isDisabling}
        >
          <IconTrash size={16} />
        </IconButton>
      )}
    </div>
  );

  const dither = needsAuth && (
    <>
      <Dither
        tone="orange"
        cx="42%"
        rx={74}
        ry={24}
        className="max-sm:hidden"
      />
      <Dither tone="orange" cy="100%" rx={170} ry={36} className="sm:hidden" />
    </>
  );

  const phoneFix = isPhone && needsAuth && (
    <div className="px-4 pb-3 pl-14">{reauthButton}</div>
  );

  if (isMcp) {
    return (
      <li>
        <Accordion type="single" collapsible>
          <Accordion.Item value={tool.id} className="border-b-0">
            {/* The dither marks the row: kept off the actions list below. */}
            <div className={clx(needsAuth && "relative isolate")}>
              {dither}
              <Accordion.Header
                className="py-3 max-sm:gap-2 max-sm:px-4"
                trigger={
                  <IconButton
                    variant="transparent"
                    size="small"
                    aria-label={t("tools.chatbotTab.expandActions")}
                  >
                    <ChevronDown className="transform transition-transform group-data-[state=open]:rotate-180" />
                  </IconButton>
                }
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {rowContent}
                </div>
                {controls}
              </Accordion.Header>
              {phoneFix}
            </div>
            <Accordion.Content className="!pl-6 !pr-6 pb-4">
              <McpActionsList
                toolId={tool.id}
                chatbotId={chatbotId}
                workspace={workspace}
                initialEnabledActions={tool.enabledActions}
              />
            </Accordion.Content>
          </Accordion.Item>
        </Accordion>
      </li>
    );
  }

  return (
    <li className={clx(needsAuth && "relative isolate")}>
      {dither}
      <div className="flex items-center gap-3 px-6 py-3 max-sm:px-4">
        {rowContent}
        {controls}
      </div>
      {phoneFix}
    </li>
  );
}

type McpActionsListProps = {
  toolId: string;
  chatbotId: string;
  workspace: string;
  initialEnabledActions: string[] | null;
};

type DiscoveredAction = {
  name: string;
  description?: string;
  inputSchema?: unknown;
  destructive?: boolean;
};

function McpActionsList({
  toolId,
  chatbotId,
  workspace,
  initialEnabledActions,
}: McpActionsListProps) {
  const { t } = useTranslation();
  const { tool, isLoading } = useGetTool(workspace, toolId);
  // null = all actions enabled (server semantic). We keep null in state to
  // avoid accidentally sending [] (none) on the first user interaction.
  const [enabledActions, setEnabledActions] = useState<string[] | null>(
    initialEnabledActions,
  );

  useEffect(() => {
    setEnabledActions((prev) => {
      if (JSON.stringify(prev) === JSON.stringify(initialEnabledActions))
        return prev;
      return initialEnabledActions;
    });
  }, [initialEnabledActions]);

  const { updateEnabledActions, isPending } = useUpdateEnabledActions(
    workspace,
    chatbotId,
    toolId,
  );

  const actions = useMemo<DiscoveredAction[]>(() => {
    const raw = tool?.discoveredActions ?? [];
    return raw
      .map((a) => a as Partial<DiscoveredAction>)
      .filter(
        (a): a is DiscoveredAction =>
          typeof a?.name === "string" && a.name.length > 0,
      );
  }, [tool?.discoveredActions]);

  const toggleAction = async (name: string, checked: boolean) => {
    const prevActions = enabledActions;
    // null means all but destructive — expand that list before mutating
    const base = prevActions ?? defaultEnabledActions(actions);
    const newList = checked
      ? Array.from(new Set([...base, name]))
      : base.filter((n) => n !== name);

    setEnabledActions(newList);

    try {
      await updateEnabledActions({ enabledActions: newList });
    } catch {
      setEnabledActions(prevActions);
      toast.error(t("tools.chatbotTab.actionsAutoSaveError"));
    }
  };

  return (
    <div className="mt-3 ml-6 rounded-md border bg-ui-bg-subtle p-3">
      <Text size="small" weight="plus">
        {t("tools.chatbotTab.actionsTitle")}
      </Text>
      {isLoading ? (
        <ListSkeleton
          label={t("general.loading")}
          rowCount={2}
          className="mt-2"
        />
      ) : actions.length === 0 ? (
        <NoRecords
          size="small"
          title={t("tools.chatbotTab.actionsEmptyTitle")}
          message={t("tools.chatbotTab.actionsEmpty")}
          icon={<IconTool />}
        />
      ) : (
        <>
          <div className="mt-2">
            <McpActionCost
              tokens={enabledActionsPromptTokens(actions, enabledActions)}
            />
          </div>
          <ul className="mt-2 space-y-2">
            {actions.map((action) => {
              const checked = isActionEnabled(action, enabledActions);
              return (
                <li key={action.name} className="flex items-start gap-2">
                  <Checkbox
                    checked={checked}
                    disabled={isPending}
                    onCheckedChange={(v) =>
                      toggleAction(action.name, v === true)
                    }
                  />
                  <div className="min-w-0">
                    <Text size="small" weight="plus" className="wrap-anywhere">
                      {action.name}
                      {action.destructive && (
                        <Badge size="2xsmall" color="red" className="ml-1.5">
                          {t("tools.destructiveAction")}
                        </Badge>
                      )}
                    </Text>
                    {action.description && (
                      <Text size="small" className="text-ui-fg-subtle">
                        {action.description}
                      </Text>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
