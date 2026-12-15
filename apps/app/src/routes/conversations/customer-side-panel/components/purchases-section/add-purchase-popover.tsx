import { useCreateOrder } from "@/hooks/api/orders";
import { useProductGroups } from "@/hooks/api/product-groups";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { I18nProvider } from "@/providers/i18n/i18n-provider";
import { MoneyInput } from "@/routes/orders/components/money-input";
import { PlusMini } from "@medusajs/icons";
import { Button, DatePicker, Label, Select, Text, toast } from "@medusajs/ui";
import { Popover as RadixPopover } from "radix-ui";
import { type FC, useState } from "react";
import { useTranslation } from "react-i18next";

const NO_GROUP = "none";

/**
 * "Thêm lần mua": staff note a purchase Ecbot did not see (in the shop, by
 * phone or on Zalo). Only the date is needed; it defaults to today.
 */
export const AddPurchasePopover: FC<{ customerId: string }> = ({
  customerId,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<Date>(() => new Date());
  const [groupId, setGroupId] = useState(NO_GROUP);
  const [amount, setAmount] = useState<number | null>(null);
  const { groups } = useProductGroups(workspaceSlug);
  const create = useCreateOrder(workspaceSlug);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setDate(new Date());
      setGroupId(NO_GROUP);
      setAmount(null);
    }
    setOpen(next);
  };

  const handleSave = async () => {
    const group = groups.find((item) => item.id === groupId);
    try {
      await create.mutateAsync({
        customerId,
        items: group
          ? [{ name: group.name, productGroupId: group.id, quantity: 1 }]
          : [],
        total: amount ?? undefined,
        status: "CONFIRMED",
        orderedAt: date.toISOString(),
      });
      toast.success(t("purchases.add.saved"));
      setOpen(false);
    } catch (error) {
      toast.error(readApiError(error).message ?? t("purchases.error"));
    }
  };

  return (
    <RadixPopover.Root open={open} onOpenChange={handleOpenChange}>
      <RadixPopover.Trigger asChild>
        <Button size="small" variant="secondary" className="self-start">
          <PlusMini />
          {t("purchases.add.button")}
        </Button>
      </RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="start"
          sideOffset={8}
          collisionPadding={8}
          className="bg-ui-bg-base shadow-elevation-flyout z-[1] flex w-[300px] flex-col rounded-lg outline-none"
        >
          <div className="flex flex-col gap-y-3 p-3">
            <Text size="small" weight="plus">
              {t("purchases.add.title")}
            </Text>
            <div className="flex flex-col gap-y-1">
              <Label size="small" weight="plus">
                {t("purchases.add.date")}
              </Label>
              <I18nProvider>
                <DatePicker
                  aria-label={t("purchases.add.date")}
                  value={date}
                  onChange={(value) => value && setDate(value)}
                />
              </I18nProvider>
            </div>
            <div className="flex flex-col gap-y-1">
              <Label size="small" weight="plus">
                {t("purchases.add.group")}{" "}
                <span className="text-ui-fg-muted font-normal">
                  {t("purchases.add.optional")}
                </span>
              </Label>
              <Select size="small" value={groupId} onValueChange={setGroupId}>
                <Select.Trigger aria-label={t("purchases.add.group")}>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value={NO_GROUP}>
                    {t("purchases.add.noGroup")}
                  </Select.Item>
                  {groups.map((group) => (
                    <Select.Item key={group.id} value={group.id}>
                      {group.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
            <div className="flex flex-col gap-y-1">
              <Label size="small" weight="plus">
                {t("purchases.add.amount")}{" "}
                <span className="text-ui-fg-muted font-normal">
                  {t("purchases.add.optional")}
                </span>
              </Label>
              <MoneyInput
                size="small"
                aria-label={t("purchases.add.amount")}
                placeholder="0"
                value={amount}
                onChange={setAmount}
              />
            </div>
          </div>
          <div className="border-ui-border-base flex justify-end gap-x-2 border-t px-3 py-2.5">
            <Button
              size="small"
              variant="secondary"
              onClick={() => setOpen(false)}
            >
              {t("actions.cancel")}
            </Button>
            <Button
              size="small"
              onClick={handleSave}
              isLoading={create.isPending}
            >
              {t("actions.save")}
            </Button>
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
};
