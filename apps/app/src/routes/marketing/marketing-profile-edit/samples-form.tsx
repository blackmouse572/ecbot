import { RouteDrawer } from "@/components/modals";
import { PlainTextEditor } from "@/components/common/plain-text-editor";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { useMarketingPosts } from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_PROFILE_LIMITS } from "../constants";
import { profileSamplesSchema, type ProfileSamplesFormData } from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";
import { voiceToSave } from "./voice-defaults";

type Props = { profile: MarketingProfileGetResponseDto };

const ROWS = Array.from({ length: MARKETING_PROFILE_LIMITS.samples });
const PICK_FROM = 5;

/** Bài mẫu: posts the shop likes the sound of, pasted or picked. */
export const SamplesForm: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { save, isPending } = useSaveProfile();
  const voice = voiceToSave(profile);
  const { posts } = useMarketingPosts(workspaceSlug, {
    perPage: PICK_FROM,
    page: 1,
    status: "PUBLISHED",
  });
  const form = useForm<ProfileSamplesFormData>({
    resolver: zodResolver(profileSamplesSchema),
    defaultValues: {
      samples: ROWS.map((_, index) => ({ text: voice.samples[index] ?? "" })),
    },
  });
  const samples = useWatch({ control: form.control, name: "samples" });
  const free = samples.findIndex((sample) => !sample.text.trim());
  const picks = (posts ?? []).filter(
    (post) => post.text && !samples.some((sample) => sample.text === post.text),
  );

  const handleSubmit = form.handleSubmit((data) =>
    save({
      voice: {
        ...voice,
        samples: data.samples.map((s) => s.text).filter(Boolean),
      },
    }),
  );

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-4 overflow-y-auto">
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.profile.samples.hint")}
          </Text>
          {ROWS.map((_, index) => (
            <Form.Field
              key={index}
              control={form.control}
              name={`samples.${index}.text`}
              render={({ field, fieldState }) => (
                <Form.Item>
                  <Form.Label optional>
                    {t("marketing.profile.samples.line", { n: index + 1 })}
                  </Form.Label>
                  <Form.Control>
                    <PlainTextEditor
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      label={t("marketing.profile.samples.line", {
                        n: index + 1,
                      })}
                      placeholder={t("marketing.profile.samples.placeholder")}
                      invalid={!!fieldState.error}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          ))}
          {free >= 0 && picks.length > 0 && (
            <div className="flex flex-col gap-y-2">
              <Text size="small" weight="plus">
                {t("marketing.profile.samples.pick")}
              </Text>
              <ul className="flex flex-col gap-y-2">
                {picks.map((post) => (
                  <li
                    key={post.id}
                    className="bg-ui-bg-subtle flex items-center gap-x-3 rounded-lg px-3 py-2"
                  >
                    <Text
                      size="small"
                      className="text-ui-fg-subtle line-clamp-2 flex-1"
                    >
                      {post.text}
                    </Text>
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      onClick={() =>
                        form.setValue(`samples.${free}.text`, post.text ?? "", {
                          shouldDirty: true,
                        })
                      }
                    >
                      {t("marketing.profile.samples.use")}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </RouteDrawer.Body>
        <ProfileFormFooter isPending={isPending} />
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
