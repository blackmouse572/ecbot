import { t } from "i18next";
import { z as zod } from "zod/v4";
import { ORDER_FORM_STATUSES } from "./constants";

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

/** A group picked from the list (id), or a new name the form creates on save. */
const groupChoice = zod
  .object({ id: zod.string().optional(), name: zod.string() })
  .nullable();

export const orderItemSchema = zod.object({
  name: zod.string().trim().min(1, t("orders.form.errors.itemName")).max(255),
  group: groupChoice,
  quantity: zod
    .number(t("orders.form.errors.quantity"))
    .int(t("orders.form.errors.quantity"))
    .min(1, t("orders.form.errors.quantity")),
  unitPrice: zod.number().int().min(0).nullable(),
});

const orderFormFields = {
  customerId: zod.string().min(1, t("orders.form.errors.customer")),
  items: zod.array(orderItemSchema).max(100),
  /** Set only when the shop typed a total other than the items' sum. */
  customTotal: zod.number().int().min(0).nullable(),
  code: zod.string().trim().max(64),
  orderedAt: zod.date(t("orders.form.errors.orderedAt")),
  status: zod.enum(ORDER_FORM_STATUSES),
  phone: zod.string().trim().max(32),
  address: zod.string().trim().max(500),
  note: zod.string().trim().max(2000),
};

const hasItemsOrTotal = (value: {
  items: unknown[];
  customTotal?: number | null;
}) => value.items.length > 0 || value.customTotal != null;

const itemsError = { path: ["items"], message: t("orders.form.errors.items") };

/** Thêm đơn: a blank code lets Ecbot make the next one. */
export const orderFormSchema = zod
  .object(orderFormFields)
  .refine(hasItemsOrTotal, itemsError);

/** Sửa: the order already has a code, so it cannot be blanked. */
export const orderEditFormSchema = zod
  .object({
    ...orderFormFields,
    code: zod.string().trim().min(1, t("orders.form.errors.code")).max(64),
  })
  .refine(hasItemsOrTotal, itemsError);

export type OrderItemFormData = zod.infer<typeof orderItemSchema>;

export type OrderFormData = zod.infer<typeof orderFormSchema>;

/** Where Thêm đơn returns to when opened from another page: a path in the app. */
export const backPathSchema = zod.string().startsWith("/");
