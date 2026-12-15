import { t } from "i18next";
import { z as zod } from "zod/v4";

export const productGroupFormSchema = zod.object({
  name: zod
    .string()
    .trim()
    .min(1, t("orders.groups.form.errors.name"))
    .max(120),
  defaultRepurchaseDays: zod
    .number(t("orders.groups.form.errors.days"))
    .int(t("orders.groups.form.errors.days"))
    .min(1, t("orders.groups.form.errors.days"))
    .max(730, t("orders.groups.form.errors.days"))
    .nullable(),
});

export type ProductGroupFormData = zod.infer<typeof productGroupFormSchema>;
