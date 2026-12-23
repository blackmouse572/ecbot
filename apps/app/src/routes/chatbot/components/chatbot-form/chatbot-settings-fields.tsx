import { TipTapEditor } from "@/components/common/tiptap-editor";
import { Input } from "@medusajs/ui";
import { Form, SingleAccordion, SwitchBox } from "@repo/ui/common-components";
import { useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { ChatbotFormInput } from "../../schemas";
import { ChatbotModelCombobox } from "./chatbot-model-combobox";

/**
 * The model, then the safety filter and its options. Tuning numbers
 * (temperature, output tokens, handoff threshold) stay folded away under
 * Advanced. Handoff and follow-up rules have their own drawer.
 */
export function ChatbotSettingsFields() {
  const { t } = useTranslation();
  const { control, watch } = useFormContext<ChatbotFormInput>();
  const guardrailOff = !watch("guardrailEnabled");
  const dimmedWhenOff = guardrailOff ? "opacity-50 pointer-events-none" : "";

  return (
    <>
      <Form.Field
        name="modelTextName"
        control={control}
        render={({ field }) => (
          <Form.Item>
            <Form.Label>{t("chatbot.create.model")}</Form.Label>
            <Form.Hint>{t("chatbot.create.modelHint")}</Form.Hint>
            <Form.Control>
              <ChatbotModelCombobox
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            </Form.Control>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />

      <SwitchBox
        label={t("chatbot.create.guardrailEnabled")}
        description={t("chatbot.create.guardrailEnabledHint")}
        control={control}
        name="guardrailEnabled"
      />
      <SwitchBox
        label={t("chatbot.create.guardrailModelEnabled")}
        description={t("chatbot.create.guardrailModelEnabledHint")}
        control={control}
        name="guardrailModelEnabled"
        className={dimmedWhenOff}
      />
      <Form.Field
        name="guardrailCustomInstruction"
        control={control}
        render={({ field }) => (
          <Form.Item className={dimmedWhenOff}>
            <Form.Label optional>
              {t("chatbot.create.guardrailCustomInstruction")}
            </Form.Label>
            <Form.Hint>
              {t("chatbot.create.guardrailCustomInstructionHint")}
            </Form.Hint>
            <Form.Control>
              <TipTapEditor
                value={field.value ?? ""}
                onChange={field.onChange}
                placeholder={t(
                  "chatbot.create.guardrailCustomInstructionPlaceholder",
                )}
                className="w-full"
              />
            </Form.Control>
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />
      <SwitchBox
        label={t("chatbot.create.guardrailEscalateOnBlock")}
        description={t("chatbot.create.guardrailEscalateOnBlockHint")}
        control={control}
        name="guardrailEscalateOnBlock"
        className={dimmedWhenOff}
      />

      <SingleAccordion.Root type="single" collapsible>
        <SingleAccordion.Item value="advanced-settings">
          <SingleAccordion.Header>
            {t("chatbot.create.advancedSettings")}
          </SingleAccordion.Header>
          <SingleAccordion.Content className="space-y-6">
            <Form.Field
              name="modelTemperature"
              control={control}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("chatbot.create.temperature")}</Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      value={(field.value as number | undefined) ?? ""}
                      type="number"
                      min="0"
                      max="2"
                      step="0.1"
                      className="w-full"
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            <Form.Field
              name="maxTokens"
              control={control}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("chatbot.create.maxTokens")}</Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      value={(field.value as number | undefined) ?? ""}
                      type="number"
                      min="1"
                      className="w-full"
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            <Form.Field
              name="handoffFallbackThreshold"
              control={control}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label optional>
                    {t("chatbot.create.handoffFallbackThreshold")}
                  </Form.Label>
                  <Form.Hint>
                    {t("chatbot.create.handoffFallbackThresholdHint")}
                  </Form.Hint>
                  <Form.Control>
                    <Input
                      {...field}
                      value={(field.value as number | undefined) ?? ""}
                      type="number"
                      min="1"
                      className="w-full"
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          </SingleAccordion.Content>
        </SingleAccordion.Item>
      </SingleAccordion.Root>
    </>
  );
}
