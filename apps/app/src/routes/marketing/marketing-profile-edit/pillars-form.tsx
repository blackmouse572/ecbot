import { RouteDrawer } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, clx, IconButton, Input, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import type { FC } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_PROFILE_LIMITS } from "../constants";
import { profilePillarsSchema, type ProfilePillarsFormData } from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";

type Props = { profile: MarketingProfileGetResponseDto };

/** Trụ cột nội dung: the topics posts rotate through, and each one's share. */
export const PillarsForm: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { save, isPending } = useSaveProfile();
  const form = useForm<ProfilePillarsFormData>({
    resolver: zodResolver(profilePillarsSchema),
    defaultValues: {
      pillars: profile.pillars.map(({ name, target, source }) => ({
        name,
        target,
        source,
      })),
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "pillars",
  });
  const pillars = useWatch({ control: form.control, name: "pillars" });
  const total = pillars.reduce((sum, p) => sum + (p.target || 0), 0);
  // zod puts the 100% check on the array itself.
  const { pillars: pillarsError } = form.formState.errors;
  const totalError = pillarsError?.root?.message ?? pillarsError?.message;

  const handleSubmit = form.handleSubmit((data) =>
    save({
      // Rows shift when one is deleted, so match the saved pillar by name.
      pillars: data.pillars.map((pillar) => {
        const saved = profile.pillars.find((p) => p.name === pillar.name);
        const same =
          saved?.name === pillar.name && saved.target === pillar.target;
        return { ...pillar, source: same ? pillar.source : "USER" };
      }),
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
            {t("marketing.profile.pillars.hint")}
          </Text>
          <div className="flex flex-col gap-y-2">
            {fields.map((row, index) => (
              <div key={row.id} className="flex items-start gap-x-2">
                <Form.Field
                  control={form.control}
                  name={`pillars.${index}.name`}
                  render={({ field }) => (
                    <Form.Item className="flex-1">
                      <Form.Control>
                        <Input
                          {...field}
                          aria-label={t("marketing.profile.pillars.name")}
                          placeholder={t(
                            "marketing.profile.pillars.namePlaceholder",
                          )}
                        />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
                <Form.Field
                  control={form.control}
                  name={`pillars.${index}.target`}
                  render={({ field: { value, onChange, ...field } }) => (
                    <Form.Item className="w-24">
                      <Form.Control>
                        <div className="relative">
                          <Input
                            {...field}
                            type="number"
                            min={0}
                            max={100}
                            aria-label={t("marketing.profile.pillars.target")}
                            className="pr-7 tabular-nums"
                            value={Number.isNaN(value) ? "" : value}
                            onChange={(event) =>
                              onChange(event.target.valueAsNumber)
                            }
                          />
                          <span className="text-ui-fg-muted txt-compact-small pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
                            %
                          </span>
                        </div>
                      </Form.Control>
                    </Form.Item>
                  )}
                />
                <IconButton
                  type="button"
                  size="base"
                  variant="transparent"
                  aria-label={t("actions.delete")}
                  onClick={() => remove(index)}
                >
                  <IconTrash className="size-4" />
                </IconButton>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-x-2">
            {fields.length < MARKETING_PROFILE_LIMITS.pillars ? (
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => append({ name: "", target: 0, source: "USER" })}
              >
                <IconPlus className="size-4" />
                {t("marketing.profile.pillars.add")}
              </Button>
            ) : (
              <span />
            )}
            {fields.length > 0 && (
              <Text
                size="small"
                className={clx(
                  "tabular-nums",
                  total === 100 ? "text-ui-fg-subtle" : "text-ui-fg-error",
                )}
              >
                {t("marketing.profile.pillars.total", { total })}
              </Text>
            )}
          </div>
          {totalError && (
            <Text size="small" className="text-ui-fg-error">
              {totalError}
            </Text>
          )}
        </RouteDrawer.Body>
        <ProfileFormFooter isPending={isPending} />
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
