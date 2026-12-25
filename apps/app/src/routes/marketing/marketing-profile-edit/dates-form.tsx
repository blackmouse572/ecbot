import { RouteDrawer } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Checkbox, IconButton, Input, Label, Text } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { format } from "date-fns";
import type { FC } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { MARKETING_PROFILE_LIMITS } from "../constants";
import { profileDatesSchema, type ProfileDatesFormData } from "../schemas";
import { ProfileFormFooter } from "./profile-form-footer";
import { useSaveProfile } from "./use-save-profile";

type Props = { profile: MarketingProfileGetResponseDto };

const pad = (n: number) => String(n).padStart(2, "0");

/** Dịp của shop: the dates Dịp sắp tới and Gợi ý add to the holidays. */
export const DatesForm: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { save, isPending } = useSaveProfile();
  const thisYear = new Date().getFullYear();
  const form = useForm<ProfileDatesFormData>({
    resolver: zodResolver(profileDatesSchema),
    defaultValues: {
      dates: [
        ...profile.shopDates.map((d) => ({
          name: d.name,
          date: `${d.year ?? thisYear}-${pad(d.month)}-${pad(d.day)}`,
          yearly: !d.year,
        })),
        // Opened from "Thêm dịp của shop": a blank row is ready to fill,
        // unless the list is already full.
        ...(profile.shopDates.length < MARKETING_PROFILE_LIMITS.shopDates
          ? [{ name: "", date: format(new Date(), "yyyy-MM-dd"), yearly: true }]
          : []),
      ],
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "dates",
  });

  const handleSubmit = form.handleSubmit((data) =>
    save({
      shopDates: data.dates
        .filter((d) => d.name)
        .map(({ name, date, yearly }) => {
          const [year, month, day] = date.split("-").map(Number);
          return { name, month, day, year: yearly ? null : year };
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
            {t("marketing.profile.dates.hint")}
          </Text>
          {fields.map((row, index) => (
            <div
              key={row.id}
              className="shadow-elevation-card-rest flex flex-col gap-y-3 rounded-lg p-3"
            >
              <div className="flex items-start gap-x-2">
                <Form.Field
                  control={form.control}
                  name={`dates.${index}.name`}
                  render={({ field }) => (
                    <Form.Item className="flex-1">
                      <Form.Label>
                        {t("marketing.profile.dates.name")}
                      </Form.Label>
                      <Form.Control>
                        <Input
                          {...field}
                          placeholder={t(
                            "marketing.profile.dates.namePlaceholder",
                          )}
                        />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
                <Form.Field
                  control={form.control}
                  name={`dates.${index}.date`}
                  render={({ field }) => (
                    <Form.Item className="w-40">
                      <Form.Label>
                        {t("marketing.profile.dates.date")}
                      </Form.Label>
                      <Form.Control>
                        <Input {...field} type="date" />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
                <IconButton
                  type="button"
                  variant="transparent"
                  className="mt-6"
                  aria-label={t("actions.delete")}
                  onClick={() => remove(index)}
                >
                  <IconTrash className="size-4" />
                </IconButton>
              </div>
              <Form.Field
                control={form.control}
                name={`dates.${index}.yearly`}
                render={({ field: { value, onChange } }) => (
                  <div className="flex items-center gap-x-2">
                    <Checkbox
                      id={`${row.id}-yearly`}
                      checked={value}
                      onCheckedChange={(checked) => onChange(checked === true)}
                    />
                    <Label htmlFor={`${row.id}-yearly`} size="small">
                      {t("marketing.profile.dates.yearly")}
                    </Label>
                  </div>
                )}
              />
            </div>
          ))}
          {fields.length < MARKETING_PROFILE_LIMITS.shopDates && (
            <Button
              type="button"
              size="small"
              variant="secondary"
              className="self-start"
              onClick={() =>
                append({
                  name: "",
                  date: format(new Date(), "yyyy-MM-dd"),
                  yearly: true,
                })
              }
            >
              <IconPlus className="size-4" />
              {t("marketing.profile.dates.add")}
            </Button>
          )}
        </RouteDrawer.Body>
        <ProfileFormFooter isPending={isPending} />
      </KeyboundForm>
    </RouteDrawer.Form>
  );
};
