import { CommandBar, clx } from "@medusajs/ui";
import type { Table as ReactTable } from "@tanstack/react-table";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

export type BulkCommand = {
  label: string;
  shortcut: string;
  action: (selection: Record<string, boolean>) => Promise<void>;
  /** Shown but not usable, with `title` saying why. */
  disabled?: boolean;
  title?: string;
};

type Props<TData> = {
  table: ReactTable<TData>;
  commands: BulkCommand[];
};

/** The bar of bulk actions that opens once rows (or cards) are picked. */
export const DataTableCommandBar = <TData,>({
  table,
  commands,
}: Props<TData>) => {
  const { t } = useTranslation();
  const rowSelection = table.getState().rowSelection;

  const handleAction = async (action: BulkCommand["action"]) => {
    await action(rowSelection).then(() => {
      table.resetRowSelection();
    });
  };

  return (
    <CommandBar open={!!Object.keys(rowSelection).length}>
      <CommandBar.Bar>
        <CommandBar.Value>
          {t("general.countSelected", {
            count: Object.keys(rowSelection).length,
          })}
        </CommandBar.Value>
        <CommandBar.Seperator />
        {commands.map((command, index) => {
          return (
            <Fragment key={index}>
              <CommandBar.Command
                label={command.label}
                shortcut={command.shortcut}
                // CommandBar only turns the shortcut off for `disabled`,
                // so the button stays focusable and shows its title.
                action={() =>
                  command.disabled ? undefined : handleAction(command.action)
                }
                disabled={command.disabled}
                aria-disabled={command.disabled}
                title={command.title}
                className={clx(
                  command.disabled &&
                    "text-ui-contrast-fg-secondary hover:bg-ui-contrast-bg-base cursor-not-allowed",
                )}
              />
              {index < commands.length - 1 && <CommandBar.Seperator />}
            </Fragment>
          );
        })}
      </CommandBar.Bar>
    </CommandBar>
  );
};
