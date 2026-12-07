import { useWorkspaceMembers } from "@/hooks/api/workspace-member";
import { useDeleteWorkspaceRole } from "@/hooks/api/workspace-roles";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { ROUTES } from "@/routes/constants";
import { Trash } from "@medusajs/icons";
import {
  Badge,
  Button,
  Container,
  Heading,
  Text,
  toast,
  usePrompt,
} from "@medusajs/ui";
import type { RoleGetResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import { IconStar } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useRoleLabel } from "../hooks/use-role-label";

const Fact: FC<{ label: string; value: ReactNode; testId?: string }> = ({
  label,
  value,
  testId,
}) => (
  <Text size="small" className="text-ui-fg-subtle">
    {label}{" "}
    <span
      data-testid={testId}
      className="text-ui-fg-base txt-compact-small-plus tabular-nums"
    >
      {value}
    </span>
  </Text>
);

/** Name, built-in chip, description, members and dates; edit for custom roles. */
export const RoleHeaderSection: FC<{ role: RoleGetResponseDto }> = ({
  role,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const prompt = usePrompt();
  const { workspaceSlug } = useWorkspaceParams();
  const { getFullDate } = useDate();
  const { label, description } = useRoleLabel()(role);
  const { count } = useWorkspaceMembers({ role: role.id, perPage: 1 });
  const deleteRole = useDeleteWorkspaceRole();
  // Built-in roles carry permissions the form cannot show, so only custom
  // roles can be edited or deleted.
  const custom = role.type === "USER";
  const rolesPath = `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceRoles}`;
  const edited = role.updatedAt !== role.createdAt;

  const handleDelete = async () => {
    const confirmed = await prompt({
      title: t("roles.delete.title"),
      description: t("roles.delete.description"),
      variant: "danger",
      confirmText: t("actions.delete"),
      cancelText: t("actions.cancel"),
    });
    if (!confirmed) return;

    try {
      await deleteRole.mutateAsync(role.id);
      toast.success(t("roles.delete.success"));
      navigate(rolesPath, { replace: true });
    } catch (error) {
      toast.error(readApiError(error).message ?? t("roles.delete.error"));
    }
  };

  return (
    <Container className="flex flex-col gap-y-4 px-6 py-4">
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex min-w-0 flex-col gap-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Heading>{label}</Heading>
            {!custom && (
              <Badge size="2xsmall" rounded="full" className="gap-x-1">
                <IconStar className="size-3" />
                {t("roles.detail.builtIn")}
              </Badge>
            )}
          </div>
          {description && (
            <Text size="small" className="text-ui-fg-subtle">
              {description}
            </Text>
          )}
        </div>
        {custom && (
          <div className="flex shrink-0 items-center gap-x-2">
            <Button size="small" variant="secondary" asChild>
              <Link to={`${rolesPath}/${role.id}/edit`}>
                {t("actions.edit")}
              </Link>
            </Button>
            <ActionMenu
              groups={[
                {
                  actions: [
                    {
                      icon: <Trash />,
                      label: t("actions.delete"),
                      onClick: handleDelete,
                    },
                  ],
                },
              ]}
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-1">
        <Fact label={t("roles.detail.members")} value={count ?? "-"} />
        <Fact
          label={t("roles.detail.createdAt")}
          value={getFullDate(role.createdAt)}
        />
        <Fact
          label={t("roles.detail.updatedAt")}
          value={edited ? getFullDate(role.updatedAt) : "-"}
          testId="role-updated-at"
        />
      </div>
    </Container>
  );
};
