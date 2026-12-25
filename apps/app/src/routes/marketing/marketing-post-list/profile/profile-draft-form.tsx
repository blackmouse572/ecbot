import { useStartProfileDraft } from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Heading, Input, Text, toast } from "@medusajs/ui";
import { Form, TagInput } from "@repo/ui/common-components";
import { IconSparkles } from "@tabler/icons-react";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  profileDraftSchema,
  type ProfileDraftFormData,
  type ProfileDraftFormInput,
} from "../../schemas";

/**
 * K0, the first visit: one link is enough. The AI also reads what the shop
 * already has in ecbot, so nothing else needs picking.
 */
export const ProfileDraftForm: FC = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const start = useStartProfileDraft(workspaceSlug);
  const form = useForm<ProfileDraftFormInput, unknown, ProfileDraftFormData>({
    resolver: zodResolver(profileDraftSchema),
    defaultValues: { website: "", competitors: [] },
  });

  const handleSubmit = form.handleSubmit(async ({ website, competitors }) => {
    try {
      await start.mutateAsync({
        ...(website && { website }),
        competitors,
      });
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.profile.draft.failed"),
      );
    }
  });

  return (
    <Form {...form}>
      <form
        onSubmit={handleSubmit}
        data-testid="profile-draft-form"
        className="flex flex-col gap-y-4 px-6 py-5 [&>*]:max-w-2xl"
      >
        <div className="flex flex-col gap-y-1">
          <Heading level="h2">{t("marketing.profile.draft.title")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.profile.draft.hint")}
          </Text>
        </div>
        <Form.Field
          control={form.control}
          name="website"
          render={({ field }) => (
            <Form.Item>
              <Form.Label optional>
                {t("marketing.profile.draft.website")}
              </Form.Label>
              <Form.Control>
                <Input {...field} placeholder="lumi.vn" />
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
        <Form.Field
          control={form.control}
          name="competitors"
          render={({ field: { value, onChange, ...field } }) => (
            <Form.Item>
              <Form.Label optional>
                {t("marketing.profile.draft.competitors")}
              </Form.Label>
              <Form.Hint>
                {t("marketing.profile.draft.competitorsHint")}
              </Form.Hint>
              <Form.Control>
                <TagInput
                  {...field}
                  value={value}
                  onChange={onChange}
                  placeholder={t(
                    "marketing.profile.draft.competitorsPlaceholder",
                  )}
                />
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
        <Text size="small" className="text-ui-fg-subtle">
          {t("marketing.profile.draft.reads")}
        </Text>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button type="submit" size="small" isLoading={start.isPending}>
            <IconSparkles className="size-4" />
            {t("marketing.profile.draft.start")}
          </Button>
          <Text size="small" className="text-ui-fg-muted">
            {t("marketing.profile.draft.time")}
          </Text>
        </div>
      </form>
    </Form>
  );
};
