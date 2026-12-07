import { EllipsisHorizontal, Plus, Trash } from "@medusajs/icons";
import {
  Button,
  IconButton,
  Input,
  Label,
  Select,
  Switch,
  Text,
  clx,
} from "@medusajs/ui";
import {
  HTTP_PARAM_IN,
  paramInDefault,
  type HttpParamIn,
} from "@repo/agent-blueprint";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import {
  EnumInput,
  SEND_IN_AUTO,
  SendInHint,
  TYPE_OPTIONS,
  type SchemaProp,
  type SchemaPropType,
} from "./json-schema-editor";

type ParamTableProps = {
  rows: SchemaProp[];
  onRowsChange: (rows: SchemaProp[]) => void;
  showErrors?: boolean;
  http: { method: string; url: string };
};

const GRID =
  "grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,4fr)_56px_32px] items-center gap-x-3";

/**
 * What the bot asks the customer for, as a table: name, kind, what the bot
 * reads it as, and whether it is required. Where it is sent and the allowed
 * values sit behind each row's ⋯.
 */
export const ParamTable: FC<ParamTableProps> = ({
  rows,
  onRowsChange,
  showErrors = false,
  http,
}) => {
  const { t } = useTranslation();
  const [openRow, setOpenRow] = useState<number | null>(null);

  const update = (index: number, patch: Partial<SchemaProp>) =>
    onRowsChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const remove = (index: number) => {
    setOpenRow(null);
    onRowsChange(rows.filter((_, i) => i !== index));
  };
  const add = () => {
    onRowsChange([
      ...rows,
      { key: "", type: "string", description: "", required: false },
    ]);
  };

  return (
    <div className="shadow-elevation-card-rest bg-ui-bg-base overflow-hidden rounded-lg">
      <div
        className={clx(
          GRID,
          "bg-ui-bg-subtle border-ui-border-base border-b px-4 py-2.5",
        )}
      >
        {(["name", "type", "meaning", "required"] as const).map((col) => (
          <Text
            key={col}
            size="small"
            weight="plus"
            className="text-ui-fg-subtle"
          >
            {t(`tools.paramTable.columns.${col}`)}
          </Text>
        ))}
      </div>
      {rows.map((row, index) => {
        const keyError = showErrors && !row.key;
        const descError = showErrors && !row.description;
        const open = openRow === index;

        return (
          <div key={index} className="border-ui-border-base border-b">
            <div className={clx(GRID, "px-4 py-2.5")}>
              <Input
                size="small"
                aria-label={t("tools.paramTable.columns.name")}
                value={row.key}
                placeholder="ma_don"
                aria-invalid={keyError || undefined}
                onChange={(e) => update(index, { key: e.target.value })}
              />
              <Select
                size="small"
                value={row.type}
                onValueChange={(v) =>
                  update(index, {
                    type: v as SchemaPropType,
                    ...(v === "boolean" ? { enum: undefined } : {}),
                  })
                }
              >
                <Select.Trigger aria-label={t("tools.paramTable.columns.type")}>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {TYPE_OPTIONS.map((type) => (
                    <Select.Item key={type} value={type}>
                      {t(`tools.paramTable.types.${type}`)}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
              <Input
                size="small"
                aria-label={t("tools.paramTable.columns.meaning")}
                value={row.description}
                placeholder={t("tools.paramTable.meaningPlaceholder")}
                aria-invalid={descError || undefined}
                onChange={(e) => update(index, { description: e.target.value })}
              />
              <Switch
                aria-label={t("tools.paramTable.requiredFor", {
                  name: row.key || index + 1,
                })}
                checked={row.required ?? false}
                onCheckedChange={(checked) =>
                  update(index, { required: checked })
                }
              />
              <IconButton
                type="button"
                size="small"
                variant="transparent"
                aria-expanded={open}
                aria-label={t("tools.paramTable.more")}
                onClick={() => setOpenRow(open ? null : index)}
              >
                <EllipsisHorizontal />
              </IconButton>
            </div>
            {(keyError || descError) && (
              <Text size="xsmall" className="text-ui-fg-error px-4 pb-2">
                {t(
                  keyError
                    ? "tools.schemaEditor.keyEmptyError"
                    : "tools.errors.schemaRowDescriptionRequired",
                )}
              </Text>
            )}
            {open && (
              <div className="bg-ui-bg-subtle flex flex-col gap-y-3 px-4 py-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-y-1">
                    <Label size="xsmall" className="text-ui-fg-subtle">
                      {t("tools.schemaEditor.sendInLabel")}
                    </Label>
                    <Select
                      size="small"
                      value={row.in ?? SEND_IN_AUTO}
                      onValueChange={(v) =>
                        update(index, {
                          in:
                            v === SEND_IN_AUTO ? undefined : (v as HttpParamIn),
                        })
                      }
                    >
                      <Select.Trigger>
                        <Select.Value />
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item value={SEND_IN_AUTO}>
                          {t("tools.schemaEditor.sendInAuto", {
                            where: t(
                              `tools.schemaEditor.sendIn.${paramInDefault(
                                http.method,
                                http.url,
                                row.key,
                              )}`,
                            ),
                          })}
                        </Select.Item>
                        {HTTP_PARAM_IN.map((where) => (
                          <Select.Item key={where} value={where}>
                            {t(`tools.schemaEditor.sendIn.${where}`)}
                          </Select.Item>
                        ))}
                      </Select.Content>
                    </Select>
                  </div>
                  {row.type !== "boolean" && (
                    <EnumInput
                      value={row.enum}
                      onCommit={(next) => update(index, { enum: next })}
                    />
                  )}
                </div>
                {row.key && <SendInHint http={http} row={row} />}
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  className="self-start"
                  onClick={() => remove(index)}
                >
                  <Trash />
                  {t("actions.delete")}
                </Button>
              </div>
            )}
          </div>
        );
      })}
      <div className="px-4 py-2">
        <Button type="button" size="small" variant="transparent" onClick={add}>
          <Plus />
          {t("tools.paramTable.add")}
        </Button>
      </div>
    </div>
  );
};
