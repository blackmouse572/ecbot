import { TipTapEditor } from "@/components/common/tiptap-editor";
import { Input } from "@medusajs/ui";
import { Form, SwitchBox } from "@repo/ui/common-components";
import { useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { ChatbotFormInput } from "../../schemas";

/**
 * When the agent hands a chat to a person (keywords) and when it messages a
 * customer again (follow-up rules, the asked-price nudge).
 */
export function ChatbotHandoffFields() {
  const { t } = useTranslation();
  const { control } = useFormContext<ChatbotFormInput>();

  return (
    <>
      <Form.Field
        name="handoffKeywords"
        control={control}
        render={({ field }) => (
          <Form.Item>
            <Form.Label optional>
              {t("chatbot.create.handoffKeywords")}
            </Form.Label>
            <Form.Hint>{t("chatbot.create.handoffKeywordsHint")}</Form.Hint>
            <Form.Control>
              <Input
                value={(field.value ?? []).join(", ")}
                onChange={(e) =>
                  field.onChange(
                    e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  )
                }
                placeholder={t("chatbot.create.handoffKeywordsPlaceholder")}
                className="w-full"
              />
            </Form.Control>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />

      <Form.Field
        name="followupRules"
        control={control}
        render={({ field }) => (
          <Form.Item>
            <Form.Label optional>
              {t("chatbot.create.followupRules")}
            </Form.Label>
            <Form.Hint>{t("chatbot.create.followupRulesHint")}</Form.Hint>
            <Form.Control>
              <TipTapEditor
                value={field.value ?? ""}
                onChange={field.onChange}
                placeholder={t("chatbot.create.followupRulesPlaceholder")}
                className="w-full"
              />
            </Form.Control>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
      <SwitchBox
        label={t("chatbot.create.abandonedIntentFollowup.label")}
        description={t("chatbot.create.abandonedIntentFollowup.description")}
        control={control}
        name="abandonedIntentFollowup"
      />
    </>
  );
}
