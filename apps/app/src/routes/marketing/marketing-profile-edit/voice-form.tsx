import { RouteDrawer } from "@/components/modals";
import { TipTapEditor } from "@/components/common/tiptap-editor";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Heading, Input, RadioGroup } from "@medusajs/ui";
import { Form, SwitchBox, TagInput } from "@repo/ui/common-components";
import type { FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  MARKETING_PROFILE_ADDRESS,
  MARKETING_PROFILE_FORMALITY,
  MARKETING_PROFILE_LIMITS,
  MARKETING_PROFILE_PERSONALITY,
} from "../constants";
import { profileVoiceSchema, type ProfileVoiceFormData } from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";
import { voiceToSave } from "./voice-defaults";

type Props = { profile: MarketingProfileGetResponseDto };

/** Giọng thương hiệu: Cách nói, Từ ngữ, and a right and a wrong sentence. */
export const VoiceForm: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { save, isPending } = useSaveProfile();
  const voice = voiceToSave(profile);
  const form = useForm<ProfileVoiceFormData>({
    resolver: zodResolver(profileVoiceSchema),
    defaultValues: {
      addressSelf: voice.addressSelf ?? "",
      addressCustomer: voice.addressCustomer ?? "",
      formality: voice.formality ?? "balanced",
      // SAFETY: the API keeps only the agent profile's personality ids.
      personality: voice.personality as ProfileVoiceFormData["personality"],
      emoji: voice.emoji,
      use: voice.use,
      avoid: voice.avoid,
      right: voice.right ?? "",
      wrong: voice.wrong ?? "",
    },
  });
  const [addressSelf, addressCustomer] = useWatch({
    control: form.control,
    name: ["addressSelf", "addressCustomer"],
  });

  const handleSubmit = form.handleSubmit((data) =>
    save({
      voice: {
        ...voice,
        ...data,
        addressSelf: data.addressSelf || null,
        addressCustomer: data.addressCustomer || null,
        right: data.right || null,
        wrong: data.wrong || null,
      },
    }),
  );

  return (
    <RouteDrawer.Form form={form}>
      <KeyboundForm
        onSubmit={handleSubmit}
        className="flex flex-1 flex-col overflow-hidden"
      >
        <RouteDrawer.Body className="flex flex-1 flex-col gap-y-6 overflow-y-auto">
          <section className="flex flex-col gap-y-4">
            <Heading level="h3">
              {t("marketing.profile.voice.howTitle")}
            </Heading>
            <div className="flex flex-col gap-y-2">
              <span className="txt-compact-small-plus text-ui-fg-base">
                {t("marketing.profile.voice.address")}
              </span>
              <div className="flex flex-wrap gap-2">
                {MARKETING_PROFILE_ADDRESS.map((pair) => {
                  const picked =
                    addressSelf === pair.self &&
                    addressCustomer === pair.customer;
                  return (
                    <Button
                      key={pair.self + pair.customer}
                      type="button"
                      size="small"
                      variant={picked ? "primary" : "secondary"}
                      aria-pressed={picked}
                      onClick={() => {
                        form.setValue("addressSelf", pair.self, {
                          shouldDirty: true,
                        });
                        form.setValue("addressCustomer", pair.customer, {
                          shouldDirty: true,
                        });
                      }}
                    >
                      {t("marketing.profile.voice.addressValue", pair)}
                    </Button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Form.Field
                  control={form.control}
                  name="addressSelf"
                  render={({ field }) => (
                    <Form.Item>
                      <Form.Label>
                        {t("marketing.profile.voice.addressSelf")}
                      </Form.Label>
                      <Form.Control>
                        <Input {...field} />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
                <Form.Field
                  control={form.control}
                  name="addressCustomer"
                  render={({ field }) => (
                    <Form.Item>
                      <Form.Label>
                        {t("marketing.profile.voice.addressCustomer")}
                      </Form.Label>
                      <Form.Control>
                        <Input {...field} />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
              </div>
            </div>
            <Form.Field
              control={form.control}
              name="formality"
              render={({ field: { value, onChange } }) => (
                <Form.Item>
                  <Form.Label>
                    {t("marketing.profile.voice.formality")}
                  </Form.Label>
                  <Form.Control>
                    <RadioGroup
                      value={value}
                      onValueChange={onChange}
                      className="flex flex-col gap-y-2"
                    >
                      {MARKETING_PROFILE_FORMALITY.map((key) => (
                        <RadioGroup.ChoiceBox
                          key={key}
                          value={key}
                          label={t(`agentBuilder.formality.${key}`)}
                          description={t(
                            `marketing.profile.voice.formalityHint.${key}`,
                          )}
                        />
                      ))}
                    </RadioGroup>
                  </Form.Control>
                </Form.Item>
              )}
            />
            <Form.Field
              control={form.control}
              name="personality"
              render={({ field: { value, onChange } }) => (
                <Form.Item>
                  <Form.Label>
                    {t("marketing.profile.voice.personality")}
                  </Form.Label>
                  <Form.Hint>
                    {t("marketing.profile.voice.personalityHint", {
                      count: MARKETING_PROFILE_LIMITS.personality,
                    })}
                  </Form.Hint>
                  <div className="flex flex-wrap gap-2">
                    {MARKETING_PROFILE_PERSONALITY.map((key) => {
                      const picked = value.includes(key);
                      const full =
                        value.length >= MARKETING_PROFILE_LIMITS.personality;
                      return (
                        <Button
                          key={key}
                          type="button"
                          size="small"
                          variant={picked ? "primary" : "secondary"}
                          aria-pressed={picked}
                          disabled={!picked && full}
                          onClick={() =>
                            onChange(
                              picked
                                ? value.filter((id) => id !== key)
                                : [...value, key],
                            )
                          }
                        >
                          {t(`agentBuilder.personality.${key}`)}
                        </Button>
                      );
                    })}
                  </div>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
            <SwitchBox
              control={form.control}
              name="emoji"
              label={t("marketing.profile.voice.emoji")}
              description={t("marketing.profile.voice.emojiHint")}
            />
          </section>
          <section className="flex flex-col gap-y-4">
            <Heading level="h3">
              {t("marketing.profile.voice.wordsTitle")}
            </Heading>
            {(["use", "avoid"] as const).map((name) => (
              <Form.Field
                key={name}
                control={form.control}
                name={name}
                render={({ field: { value, onChange, ...field } }) => (
                  <Form.Item>
                    <Form.Label optional>
                      {t(`marketing.profile.voice.${name}`)}
                    </Form.Label>
                    <Form.Control>
                      <TagInput
                        {...field}
                        value={value}
                        onChange={onChange}
                        placeholder={t(
                          `marketing.profile.voice.${name}Placeholder`,
                        )}
                      />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
            ))}
          </section>
          <section className="flex flex-col gap-y-4">
            <Heading level="h3">
              {t("marketing.profile.voice.pairTitle")}
            </Heading>
            {(["right", "wrong"] as const).map((name) => (
              <Form.Field
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label optional>
                      {t(`marketing.profile.voice.${name}`)}
                    </Form.Label>
                    <Form.Control>
                      <TipTapEditor
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={t(
                          `marketing.profile.voice.${name}Placeholder`,
                        )}
                        className="w-full"
                      />
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
            ))}
          </section>
        </RouteDrawer.Body>
        <ProfileFormFooter isPending={isPending} />
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
