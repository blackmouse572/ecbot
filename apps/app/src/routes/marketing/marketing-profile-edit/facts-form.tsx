import { TipTapEditor } from "@/components/common/tiptap-editor";
import { RouteDrawer } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { useMarketingPostSuggestSettings } from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { profileFactsSchema, type ProfileFactsFormData } from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";

type Props = { profile: MarketingProfileGetResponseDto };

const FIELDS = ["hotline", "link", "address", "neverMention"] as const;

/** Thông tin cố định: written into posts exactly as typed here. */
export const FactsForm: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { save, isPending } = useSaveProfile();
  // Không nhắc đến used to live in Cài đặt gợi ý; its old text fills in
  // until these facts are first saved, so clearing it sticks.
  const { settings } = useMarketingPostSuggestSettings(workspaceSlug);
  const facts = profile.facts;
  const legacyAvoid = facts ? "" : (settings?.avoid ?? "");
  const form = useForm<ProfileFactsFormData>({
    resolver: zodResolver(profileFactsSchema),
    values: {
      hotline: facts?.hotline ?? "",
      link: facts?.link ?? "",
      address: facts?.address ?? "",
      neverMention: facts?.neverMention ?? legacyAvoid,
    },
    resetOptions: { keepDirtyValues: true },
  });

  const handleSubmit = form.handleSubmit((data) =>
    save({
      facts: {
        hotline: data.hotline || null,
        link: data.link || null,
        address: data.address || null,
        neverMention: data.neverMention || null,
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
            {t("marketing.profile.facts.hint")}
          </Text>
          {FIELDS.map((name) => (
            <Form.Field
              key={name}
              control={form.control}
              name={name}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label optional>
                    {t(`marketing.profile.facts.${name}`)}
                  </Form.Label>
                  {name === "neverMention" && (
                    <Form.Hint>
                      {t("marketing.profile.facts.neverMentionHint")}
                    </Form.Hint>
                  )}
                  <Form.Control>
                    {name === "neverMention" ? (
                      <TipTapEditor
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={t(
                          "marketing.profile.facts.neverMentionPlaceholder",
                        )}
                        className="w-full"
                      />
                    ) : (
                      <Input
                        {...field}
                        type={name === "link" ? "url" : "text"}
                        placeholder={t(
                          `marketing.profile.facts.${name}Placeholder`,
                        )}
                      />
                    )}
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          ))}
        </RouteDrawer.Body>
        <ProfileFormFooter isPending={isPending} />
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
