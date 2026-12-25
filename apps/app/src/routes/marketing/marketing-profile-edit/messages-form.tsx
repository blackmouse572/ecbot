import { RouteDrawer } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { zodResolver } from "@hookform/resolvers/zod";
import { Input, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_PROFILE_LIMITS } from "../constants";
import {
  profileMessagesSchema,
  type ProfileMessagesFormData,
} from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";

type Props = { profile: MarketingProfileGetResponseDto };

const ROWS = Array.from({ length: MARKETING_PROFILE_LIMITS.messages });

/** Thông điệp chính: up to three lines every post should get across. */
export const MessagesForm: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { save, isPending } = useSaveProfile();
  const form = useForm<ProfileMessagesFormData>({
    resolver: zodResolver(profileMessagesSchema),
    defaultValues: {
      messages: ROWS.map((_, index) => ({
        text: profile.messages[index]?.text ?? "",
        source: profile.messages[index]?.source ?? "USER",
      })),
    },
  });

  const handleSubmit = form.handleSubmit((data) =>
    save({
      messages: data.messages
        .map((message, index) => ({
          text: message.text,
          // A line the shop rewrote is theirs now.
          source:
            message.text === profile.messages[index]?.text
              ? message.source
              : ("USER" as const),
        }))
        .filter((message) => message.text),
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
            {t("marketing.profile.messages.hint")}
          </Text>
          {ROWS.map((_, index) => (
            <Form.Field
              key={index}
              control={form.control}
              name={`messages.${index}.text`}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label optional={index > 0}>
                    {t("marketing.profile.messages.line", { n: index + 1 })}
                  </Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      placeholder={
                        index === 0
                          ? t("marketing.profile.messages.placeholder")
                          : undefined
                      }
                    />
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
