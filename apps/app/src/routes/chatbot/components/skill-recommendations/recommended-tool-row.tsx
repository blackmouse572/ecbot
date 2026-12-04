import { useGetToolkitDetail } from "@/hooks/api/tools";
import { ToolLogo } from "@/routes/tools/components/tool-logo";
import { ROUTES } from "@/routes/constants";
import { withOriginAgent } from "@/utils/origin-agent";
import { Button, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  workspace: string;
  chatbotId: string;
  slug: string;
  /** Why it fits this shop; the toolkit's own line when empty. */
  reason?: string;
};

/**
 * One suggested marketplace tool. Connecting opens its install page in a new
 * tab, so the builder stays put; the install turns it on for this agent.
 * Hidden when the catalog does not have the toolkit.
 */
export const RecommendedToolRow: FC<Props> = ({
  workspace,
  chatbotId,
  slug,
  reason,
}) => {
  const { t } = useTranslation();
  const { toolkit, isLoading, isError } = useGetToolkitDetail(workspace, slug);
  if (isLoading || isError || !toolkit) return null;

  const href = withOriginAgent(
    `/${workspace}/${ROUTES.Tools}/marketplace/${slug}`,
    chatbotId,
  );

  return (
    <li className="flex items-center gap-x-3 px-3 py-2.5">
      <ToolLogo name={toolkit.name} logo={toolkit.meta.logo} size="small" />
      <div className="min-w-0 flex-1">
        <Text size="small" weight="plus" leading="compact">
          {toolkit.name}
        </Text>
        <Text size="xsmall" leading="compact" className="text-ui-fg-subtle">
          {reason ||
            t(`skillRecommendations.tools.${slug}`, { defaultValue: "" })}
        </Text>
      </div>
      <Button size="small" variant="secondary" asChild>
        <a href={href} target="_blank" rel="noreferrer">
          {t("skillRecommendations.connect")}
        </a>
      </Button>
    </li>
  );
};
