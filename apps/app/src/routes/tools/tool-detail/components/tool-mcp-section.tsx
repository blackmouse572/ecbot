import { SquareTwoStack } from "@medusajs/icons";
import {
  Badge,
  Button,
  Container,
  Heading,
  IconButton,
  Text,
  toast,
} from "@medusajs/ui";
import { Section, SectionRow } from "@repo/ui/common-components";
import type { ToolResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { IconRefresh } from "@tabler/icons-react";
import {
  useRediscoverTool,
  type ComposioToolkitDetail,
} from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { readMcpActions } from "../../mcp-actions";
import { ToolMcpActions } from "./tool-mcp-actions";

type ToolMcpSectionProps = {
  item: ToolResponseDto;
  toolkit?: ComposioToolkitDetail;
};

export const ToolMcpSection = ({ item, toolkit }: ToolMcpSectionProps) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { rediscover, isPending } = useRediscoverTool(workspaceSlug, item.id);

  const actions = readMcpActions(item.discoveredActions);
  // A toolkit installed as it is repeats its own text in the page's title card.
  const toolkitDescription = toolkit?.meta.description;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(item.mcpServerUrl ?? "");
      toast.success(t("tools.details.fields.mcpServerUrlCopied"));
    } catch {
      // Denied, or a page not served over HTTPS.
      toast.error(t("tools.details.fields.mcpServerUrlCopyFailed"));
    }
  };

  const handleRediscover = async () => {
    try {
      await rediscover();
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("tools.details.discover.error"),
      );
    }
  };

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4 flex items-center justify-between">
        <Heading level="h2">{t("tools.details.sections.mcp")}</Heading>
        <Button
          size="small"
          variant="secondary"
          onClick={handleRediscover}
          isLoading={isPending}
          disabled={isPending}
        >
          <IconRefresh size={14} />
          {t("tools.details.fields.discoveredActionsReload")}
        </Button>
      </div>
      <Section variant="spaced">
        <SectionRow
          title={t("tools.details.fields.mcpProvider")}
          value={
            item.mcpProvider
              ? t(`tools.list.filters.providerOptions.${item.mcpProvider}`, {
                  defaultValue: item.mcpProvider,
                })
              : "-"
          }
        />
        {item.mcpServerUrl && (
          <SectionRow
            title={t("tools.details.fields.mcpServerUrl")}
            value={
              <div className="flex min-w-0 items-start justify-end gap-x-2">
                <Text
                  size="small"
                  className="line-clamp-6 min-w-0 break-all"
                  title={item.mcpServerUrl}
                >
                  {item.mcpServerUrl}
                </Text>
                <IconButton
                  size="2xsmall"
                  variant="transparent"
                  className="shrink-0"
                  aria-label={t("actions.copy")}
                  onClick={copyUrl}
                >
                  <SquareTwoStack />
                </IconButton>
              </div>
            }
          />
        )}
        {(item.source as Record<string, unknown> | undefined)?.toolkit && (
          <SectionRow
            title={t("tools.details.fields.composioToolkit")}
            value={String((item.source as Record<string, unknown>).toolkit)}
          />
        )}
        {toolkit && (
          <>
            {toolkitDescription !== item.description && (
              <SectionRow
                title={t("tools.details.fields.toolkitDescription")}
                value={toolkitDescription}
              />
            )}
            {toolkit.meta.tools_count > 0 && (
              <SectionRow
                title={t("tools.details.fields.toolkitToolsCount")}
                value={String(toolkit.meta.tools_count)}
              />
            )}
            {toolkit.meta.categories.length > 0 && (
              <SectionRow
                title={t("tools.details.fields.toolkitCategories")}
                value={
                  <div className="flex min-w-0 flex-wrap justify-end gap-1">
                    {toolkit.meta.categories.map((c) => (
                      <Badge
                        key={c.id}
                        size="2xsmall"
                        className="min-w-0 max-w-full"
                      >
                        <span className="min-w-0 truncate" title={c.name}>
                          {c.name}
                        </span>
                      </Badge>
                    ))}
                  </div>
                }
              />
            )}
          </>
        )}
      </Section>
      <ToolMcpActions actions={actions} />
    </Container>
  );
};
