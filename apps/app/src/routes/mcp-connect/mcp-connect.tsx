import {
  useMcpWorkspaces,
  useAllowMcpConnection,
} from "@/hooks/api/mcp-connect";
import { useMe } from "@/hooks/api/users";
import { useLogout } from "@/hooks/api/auth";
import { useLastWorkspaceSlug } from "@/modules/workspace";
import {
  Avatar,
  Button,
  Checkbox,
  Heading,
  Text,
  clx,
  toast,
} from "@medusajs/ui";
import { IconCheck, IconTerminal2 } from "@tabler/icons-react";
import { useEffect, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useSearchParams } from "react-router-dom";
import { mcpCompleteUrl } from "./constants";
import { useMcpRoleLabel } from "./use-mcp-role-label";

/**
 * /mcp/connect: an AI assistant asks to use the Ecbot MCP server. The MCP
 * server sends the browser here with a consent handle; the user ticks the
 * workspaces it may work in, and "Cho phép" hands a one-time code back to
 * the MCP server, which finishes the sign-in.
 */
export const McpConnect: FC = () => {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const location = useLocation();
  const handle = params.get("handle");
  const client = params.get("client") || t("mcpConnect.unknownClient");
  const redirectHost = params.get("redirect");
  const isLocal = params.get("local") === "1";

  const { data: workspaces, isLoading, isError } = useMcpWorkspaces();
  const { user } = useMe();
  const logout = useLogout();
  const lastSlug = useLastWorkspaceSlug();
  const roleLabel = useMcpRoleLabel();
  const allow = useAllowMcpConnection();
  const [leaving, setLeaving] = useState(false);

  const connectable = (workspaces ?? []).filter((w) => w.canConnect);
  const [ticked, setTicked] = useState<string[]>([]);
  useEffect(() => {
    if (ticked.length > 0 || connectable.length === 0) return;
    const last = connectable.find((w) => w.slug === lastSlug);
    setTicked([(last ?? connectable[0]).id]);
    // Preselect once, when the list first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaces]);

  const toggle = (id: string, on: boolean) =>
    setTicked((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));

  const leave = (url: string) => {
    setLeaving(true);
    window.location.assign(url);
  };

  const onAllow = async () => {
    if (!handle) return;
    try {
      const code = await allow.mutateAsync({
        handle,
        // The API takes at most 80 characters.
        clientName: client.slice(0, 80),
        workspaceIds: ticked,
      });
      leave(mcpCompleteUrl({ handle, code }));
    } catch {
      toast.error(t("mcpConnect.error"));
    }
  };

  const onCancel = () => {
    if (handle) leave(mcpCompleteUrl({ handle, denied: "1" }));
  };

  const switchAccount = () =>
    logout({
      to: `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`,
    });

  return (
    <main className="bg-ui-bg-subtle flex min-h-screen flex-col items-center justify-center gap-y-4 p-4">
      <div className="flex items-center gap-x-2.5" aria-hidden>
        <div className="bg-ui-bg-base shadow-borders-base text-ui-fg-subtle flex size-8 items-center justify-center rounded-lg">
          <IconTerminal2 size={18} stroke={1.75} />
        </div>
        <div className="border-ui-border-strong w-10 border-t-[1.5px] border-dashed" />
        <div className="bg-ui-button-neutral shadow-buttons-neutral flex size-8 items-center justify-center rounded-lg">
          <img src="/favicon/favicon.svg" alt="" className="size-5" />
        </div>
      </div>

      <section className="bg-ui-bg-base shadow-elevation-card-rest w-full max-w-[400px] rounded-lg">
        <div className="flex flex-col gap-y-1.5 px-6 pb-4 pt-5">
          <Heading level="h1">{t("mcpConnect.title", { client })}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("mcpConnect.description")}
          </Text>
        </div>

        {!handle ? (
          <Text size="small" className="text-ui-fg-error px-6 pb-5">
            {t("mcpConnect.invalidLink")}
          </Text>
        ) : (
          <>
            <div className="flex flex-col gap-y-1.5 px-6 pb-4">
              <div className="flex items-baseline justify-between">
                <Text size="small" weight="plus">
                  {t("mcpConnect.workspaces")}
                </Text>
                {connectable.length > 0 && (
                  <Text size="xsmall" className="text-ui-fg-muted">
                    {t("mcpConnect.selected", { count: ticked.length })}
                  </Text>
                )}
              </div>
              {isLoading ? (
                <div className="bg-ui-bg-component h-10 animate-pulse rounded-md" />
              ) : isError ? (
                <Text size="small" className="text-ui-fg-error">
                  {t("mcpConnect.error")}
                </Text>
              ) : connectable.length === 0 ? (
                <Text size="small" className="text-ui-fg-subtle">
                  {t("mcpConnect.noWorkspace")}
                </Text>
              ) : (
                <ul className="divide-ui-border-base border-ui-border-base divide-y overflow-hidden rounded-md border">
                  {connectable.map((workspace) => {
                    const on = ticked.includes(workspace.id);
                    return (
                      <li key={workspace.id}>
                        <label
                          className={clx(
                            "flex h-10 cursor-pointer items-center gap-x-2.5 px-2.5",
                            on
                              ? "bg-ui-bg-highlight"
                              : "hover:bg-ui-bg-base-hover",
                          )}
                        >
                          <Checkbox
                            checked={on}
                            onCheckedChange={(v) =>
                              toggle(workspace.id, v === true)
                            }
                          />
                          <Avatar
                            variant="squared"
                            size="xsmall"
                            fallback={workspace.name.slice(0, 2).toUpperCase()}
                            src={workspace.avatar ?? undefined}
                          />
                          <Text size="small" className="flex-1 truncate">
                            {workspace.name}
                          </Text>
                          <Text size="xsmall" className="text-ui-fg-muted">
                            {roleLabel(workspace)}
                          </Text>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-ui-border-base flex flex-col gap-y-2.5 border-t px-6 py-4">
              <Text size="small" weight="plus">
                {t("mcpConnect.canDo")}
              </Text>
              {(["mcpConnect.canDoRole", "mcpConnect.canDoAsk"] as const).map(
                (key) => (
                  <div key={key} className="flex gap-x-2">
                    <IconCheck
                      size={16}
                      stroke={1.75}
                      className="text-ui-fg-subtle mt-0.5 shrink-0"
                    />
                    <Text size="small" className="text-ui-fg-subtle">
                      {t(key)}
                    </Text>
                  </div>
                ),
              )}
            </div>

            {user && (
              <div className="border-ui-border-base flex items-center gap-x-3 border-t px-6 py-3">
                <Avatar
                  size="small"
                  fallback={(user.name || user.email)[0].toUpperCase()}
                  src={user.photo?.cdnUrl ?? user.avatar}
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <Text size="xsmall" weight="plus" className="truncate">
                    {user.name}
                  </Text>
                  <Text size="xsmall" className="text-ui-fg-subtle truncate">
                    {user.email}
                  </Text>
                </div>
                <Button
                  variant="transparent"
                  size="small"
                  className="text-ui-fg-interactive shrink-0"
                  onClick={switchAccount}
                >
                  {t("mcpConnect.switchAccount")}
                </Button>
              </div>
            )}

            <div className="border-ui-border-base flex justify-end gap-x-2 border-t px-6 py-3">
              <Button
                variant="secondary"
                size="small"
                disabled={leaving}
                onClick={onCancel}
              >
                {t("actions.cancel")}
              </Button>
              <Button
                size="small"
                disabled={ticked.length === 0 || leaving}
                isLoading={allow.isPending || leaving}
                onClick={onAllow}
              >
                {t("mcpConnect.allow")}
              </Button>
            </div>
          </>
        )}
      </section>

      {handle && (
        <Text
          size="xsmall"
          className="text-ui-fg-muted max-w-[400px] text-center"
        >
          {isLocal || !redirectHost
            ? t("mcpConnect.warning")
            : t("mcpConnect.warningHost", { host: redirectHost })}
        </Text>
      )}
    </main>
  );
};
