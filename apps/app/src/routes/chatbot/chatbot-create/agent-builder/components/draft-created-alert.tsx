import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ENTER_LIFT_180 } from "@/libs/motion";
import { ROUTES } from "@/routes/constants";
import { Alert, Button, Text, clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type Props = {
  chatbotId: string;
  agentName: string;
  /** Questions a new agent asks that the owner hasn't answered yet. */
  left: number;
};

/** L4: the draft exists once it has a name; every other answer can wait. */
export const DraftCreatedAlert: FC<Props> = ({
  chatbotId,
  agentName,
  left,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  return (
    <Alert
      variant="success"
      className={clx(ENTER_LIFT_180, "[transition-delay:20ms]")}
    >
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex flex-col gap-0.5">
          <Text size="small" weight="plus">
            {t("agentBuilder.ui.createdTitle", { name: agentName })}
          </Text>
          <Text size="small" className="text-ui-fg-subtle">
            {t("agentBuilder.ui.createdBody")}
            {left > 0 && (
              <> {t("agentBuilder.ui.unanswered", { count: left })}.</>
            )}
          </Text>
        </div>
        <Button size="small" variant="secondary" className="shrink-0" asChild>
          <Link to={`/${workspaceSlug}/${ROUTES.Chatbot}/${chatbotId}`}>
            {t("agentBuilder.ui.later")}
          </Link>
        </Button>
      </div>
    </Alert>
  );
};
