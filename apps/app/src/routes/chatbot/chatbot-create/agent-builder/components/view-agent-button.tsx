import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ArrowUpRightOnBox } from "@medusajs/icons";
import { Button } from "@medusajs/ui";
import type { ComponentProps, FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type ViewAgentButtonProps = Pick<
  ComponentProps<typeof Button>,
  "size" | "variant"
> & {
  chatbotId: string;
};

/** Opens the live agent's details page in the current workspace. */
export const ViewAgentButton: FC<ViewAgentButtonProps> = ({
  chatbotId,
  size = "small",
  variant = "primary",
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  return (
    <Button size={size} variant={variant} asChild>
      <Link to={`/${workspaceSlug}/${ROUTES.Chatbot}/${chatbotId}`}>
        <ArrowUpRightOnBox />
        {t("agentBuilder.ui.viewAgent")}
      </Link>
    </Button>
  );
};
