import {
  useDeleteWorkspace,
  useWorkspace,
  workspaceQueryKeys,
} from "@/hooks/api/workspace";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Dither } from "@/components/common/dither/dither";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useDate } from "@/hooks/use-date";
import { ROUTES } from "@/routes/constants";
import { PencilSquare, Trash } from "@medusajs/icons";
import {
  Avatar,
  Badge,
  Button,
  Container,
  Heading,
  IconButton,
  Text,
  toast,
  usePrompt,
} from "@medusajs/ui";
import { SingleColumnPageSkeleton } from "@repo/ui/common-components";
import { SingleColumnPage } from "@repo/ui/layout";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { OrderSettingsCard } from "./components/order-settings-card";

export const WorkspaceDetails = () => {
  const { t } = useTranslation();
  const { workspace, isLoading, isError, error } = useWorkspace();
  const { workspaceSlug } = useWorkspaceParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const dialog = usePrompt();
  const deleteWorkspace = useDeleteWorkspace();
  const { getFullDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const handleDelete = async () => {
    if (!workspace) return;

    const confirmed = await dialog({
      title: t("workspace.delete.confirm.title"),
      description: t("workspace.delete.confirm.description"),
      verificationText: workspace.slug,
      verificationInstruction: t("general.typeToConfirm"),
      confirmText: t("workspace.delete.confirm.confirm"),
      cancelText: t("actions.cancel"),
    });

    if (!confirmed) return;

    try {
      await deleteWorkspace.mutateAsync();
      // Settle the list before navigating so the post-delete redirect never
      // sees the workspace we just removed.
      await queryClient.refetchQueries({ queryKey: workspaceQueryKeys.list() });
      toast.success(t("workspace.delete.success"));
      navigate("/");
    } catch (e) {
      console.error("Failed to delete workspace:", e);
      toast.error(t("workspace.delete.error"));
    }
  };

  const editTo = `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.Workspace}/edit`;

  if (isLoading) {
    return <SingleColumnPageSkeleton sections={3} />;
  }

  if (isError) {
    throw error;
  }

  if (!workspace) {
    return (
      <Container className="flex items-center justify-center h-64">
        <Text>{t("workspace.error.notFound")}</Text>
      </Container>
    );
  }

  return (
    <SingleColumnPage hasOutlet>
      <Container className="relative isolate flex flex-wrap items-center justify-between gap-4 p-6 max-sm:flex-nowrap max-sm:items-start max-sm:p-4">
        <Dither tone="blue" rx={isPhone ? 96 : 420} ry={isPhone ? 48 : 130} />
        <div className="flex min-w-0 items-center gap-x-4">
          <Avatar
            src={workspace.avatar}
            fallback={workspace.name.charAt(0).toUpperCase()}
            size="xlarge"
          />
          <div className="flex min-w-0 flex-col gap-y-1.5">
            <Heading level="h1" className="truncate">
              {workspace.name}
            </Heading>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Badge size="small">/{workspace.slug}</Badge>
              <Text size="small" className="text-ui-fg-subtle">
                {t("workspace.details.createdOn", {
                  date: getFullDate(workspace.createdAt),
                })}
              </Text>
            </div>
          </div>
        </div>

        {isPhone ? (
          <IconButton asChild size="small" className="shrink-0">
            <Link to={editTo} aria-label={t("actions.edit")}>
              <PencilSquare />
            </Link>
          </IconButton>
        ) : (
          <Button asChild variant="secondary" size="small">
            <Link to={editTo}>
              <PencilSquare className="h-4 w-4" />
              {t("actions.edit")}
            </Link>
          </Button>
        )}
      </Container>

      <OrderSettingsCard workspace={workspaceSlug} />

      <Container className="flex flex-col gap-y-4 border border-rose-500/40">
        <div className="flex flex-col gap-y-1">
          <Heading level="h2" className="text-ui-fg-base">
            {t("workspace.delete.dangerZone.title")}
          </Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("workspace.delete.dangerZone.description")}
          </Text>
        </div>
        <div>
          <Button
            variant="danger"
            size="small"
            onClick={handleDelete}
            isLoading={deleteWorkspace.isPending}
          >
            <Trash className="h-4 w-4" />
            {t("workspace.delete.dangerZone.action")}
          </Button>
        </div>
      </Container>
    </SingleColumnPage>
  );
};

export const Component = WorkspaceDetails;
