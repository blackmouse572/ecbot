import {
  useOrderSettings,
  useUpdateOrderSettings,
  type OrderSettingsGetResponseDto,
} from "@/hooks/api/orders";
import { readApiError } from "@/libs/api-error";
import {
  Container,
  Heading,
  Input,
  Label,
  Switch,
  Text,
  toast,
} from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import { useId, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { ORDER_CODE_PREFIX, codeWith } from "./order-code";

/** Bán hàng (frame 16e): the Quản lý đơn hàng switch and the order code prefix. */
export const OrderSettingsCard: FC<{ workspace: string }> = ({ workspace }) => {
  const { t } = useTranslation();
  const { settings } = useOrderSettings(workspace);
  const canEdit = useAbility().can("update", "ORDER");

  if (!settings) return null;

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("workspace.orders.title")}</Heading>
      </div>
      <EnabledRow workspace={workspace} settings={settings} canEdit={canEdit} />
      {settings.enabled && (
        <PrefixRow
          key={settings.codePrefix}
          workspace={workspace}
          settings={settings}
          canEdit={canEdit}
        />
      )}
    </Container>
  );
};

type RowProps = {
  workspace: string;
  settings: OrderSettingsGetResponseDto;
  canEdit: boolean;
};

const EnabledRow: FC<RowProps> = ({ workspace, settings, canEdit }) => {
  const { t } = useTranslation();
  const id = useId();
  const { mutateAsync, isPending } = useUpdateOrderSettings(workspace);

  const onChange = async (enabled: boolean) => {
    try {
      await mutateAsync({ enabled });
      toast.success(
        t(enabled ? "workspace.orders.turnedOn" : "workspace.orders.turnedOff"),
      );
    } catch (error) {
      toast.error(readApiError(error).message ?? t("workspace.orders.error"));
    }
  };

  return (
    <div className="flex items-center justify-between gap-x-4 px-6 py-4">
      <div className="flex flex-col gap-y-1">
        <Label htmlFor={id} size="small" weight="plus">
          {t("workspace.orders.enabled")}
        </Label>
        <Text size="small" className="text-ui-fg-subtle">
          {t("workspace.orders.enabledHint")}
        </Text>
      </div>
      <Switch
        className="shrink-0"
        id={id}
        checked={settings.enabled}
        disabled={!canEdit || isPending}
        onCheckedChange={onChange}
      />
    </div>
  );
};

const PrefixRow: FC<RowProps> = ({ workspace, settings, canEdit }) => {
  const { t } = useTranslation();
  const id = useId();
  const { mutateAsync, isPending } = useUpdateOrderSettings(workspace);
  const [value, setValue] = useState(settings.codePrefix);
  const valid = ORDER_CODE_PREFIX.test(value);

  const save = async () => {
    const codePrefix = value.toUpperCase();

    if (!valid || codePrefix === settings.codePrefix) return;

    try {
      await mutateAsync({ codePrefix });
      toast.success(t("workspace.orders.prefixSaved"));
    } catch (error) {
      toast.error(readApiError(error).message ?? t("workspace.orders.error"));
    }
  };

  return (
    <div className="flex items-center justify-between gap-x-4 px-6 py-4">
      <div className="flex flex-col gap-y-1">
        <Label htmlFor={id} size="small" weight="plus">
          {t("workspace.orders.prefix")}
        </Label>
        <Text
          size="small"
          className={valid ? "text-ui-fg-subtle" : "text-ui-fg-error"}
        >
          {valid
            ? t("workspace.orders.prefixExample", {
                code: codeWith(value, settings.nextCode),
              })
            : t("workspace.orders.prefixInvalid")}
        </Text>
      </div>
      <Input
        id={id}
        className="w-32 shrink-0 font-mono uppercase"
        value={value}
        maxLength={8}
        disabled={!canEdit || isPending}
        aria-invalid={!valid}
        onChange={(event) => setValue(event.target.value.trim())}
        onBlur={save}
        onKeyDown={(event) => event.key === "Enter" && save()}
      />
    </div>
  );
};
