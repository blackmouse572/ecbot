import { WorkspaceAvatarPicker } from "@/components/workspace-avatar-picker";
import { RouteDrawer, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useEditWorkspace } from "@/hooks/api/workspace";
import { workspaceAvatarFromUrl } from "@/libs/workspace-avatar";
import { ROUTES } from "@/routes/constants";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Input, toast } from "@medusajs/ui";
import type { WorkSpaceGetResponseDto } from "@repo/client";
import { Form } from "@repo/ui/common-components";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  createWorkspaceEditSchema,
  type WorkspaceEditFormData,
} from "../schemas";

type WorkspaceEditFormProps = {
  workspace: WorkSpaceGetResponseDto;
};

export function WorkspaceEditForm({ workspace }: WorkspaceEditFormProps) {
  const { t } = useTranslation();
  const { handleSuccess } = useRouteModal();
  const currentAvatar = workspaceAvatarFromUrl(workspace.avatar);

  const form = useForm<WorkspaceEditFormData>({
    resolver: zodResolver(createWorkspaceEditSchema(workspace.slug)),
    defaultValues: {
      name: workspace.name || "",
      slug: workspace.slug || "",
      avatar: workspace.avatar
        ? currentAvatar
          ? { seed: currentAvatar.seed, color: currentAvatar.color }
          : { previewUrl: workspace.avatar }
        : undefined,
    },
  });

  const { mutateAsync, isPending } = useEditWorkspace();

  const handleSubmit = form.handleSubmit(
    async ({ name, slug, avatar }) => {
      try {
        // Only what changed: a new file, or a preset or colour the owner
        // picked. The drawer pre-fills the seed and colour behind the current
        // avatar, so an unchanged one sends nothing and the API keeps it.
        const changed =
          !avatar?.file &&
          !!avatar?.seed &&
          (avatar.seed !== currentAvatar?.seed ||
            avatar.color !== currentAvatar?.color);

        await mutateAsync({
          name,
          slug,
          avatarSeed: changed ? avatar?.seed : undefined,
          avatarColor: changed ? avatar?.color : undefined,
          image: avatar?.file,
        });
        // The slug is the URL: after a change, the old one no longer resolves.
        handleSuccess(`/${slug}/${ROUTES.Settings}/${ROUTES.Workspace}`);
      } catch (error) {
        console.error("Failed to update workspace:", error);
        toast.error(t("workspace.edit.error"));
      }
    },
    (e) => console.log(e),
  );

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-8 overflow-y-auto">
          <div className="flex flex-col gap-y-4">
            <Form.Field
              control={form.control}
              name="name"
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("fields.name")}</Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      placeholder={t("workspace.placeholders.name")}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            <Form.Field
              control={form.control}
              name="slug"
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("fields.slug")}</Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      placeholder={t("workspace.placeholders.slug")}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            <Form.Field
              control={form.control}
              name="avatar"
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Label optional>
                    {t("workspace.fields.avatar")}
                  </Form.Label>
                  <Form.Control>
                    <WorkspaceAvatarPicker
                      value={field.value}
                      onChange={field.onChange}
                      hasError={!!fieldState.error?.message}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          </div>
        </RouteDrawer.Body>
        <RouteDrawer.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <RouteDrawer.Close asChild>
              <Button size="small" variant="secondary">
                {t("actions.cancel")}
              </Button>
            </RouteDrawer.Close>
            <Button size="small" type="submit" isLoading={isPending}>
              {isPending ? t("workspace.edit.updating") : t("actions.save")}
            </Button>
          </div>
        </RouteDrawer.Footer>
      </KeyboundForm>
    </RouteDrawer.Form>
  );
}
