import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { AccountListResponseDto } from "@repo/client";
import { clx } from "@medusajs/ui";
import { CheckMini, ExclamationCircleSolid } from "@medusajs/icons";
import type { FC } from "react";

type Account = Pick<AccountListResponseDto, "id" | "name" | "type">;

type PostAccountPickerProps = {
  accounts: Account[];
  value: string[];
  onChange: (value: string[]) => void;
  label: string;
  /** Picked accounts that cannot take the post as it is, shown in red. */
  invalid?: string[];
};

/** Đăng lên: one chip per account; a ticked chip goes in the post. */
export const PostAccountPicker: FC<PostAccountPickerProps> = ({
  accounts,
  value,
  onChange,
  label,
  invalid = [],
}) => {
  const toggle = (id: string) =>
    onChange(
      value.includes(id)
        ? value.filter((chosen) => chosen !== id)
        : [...value, id],
    );

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {accounts.map((account) => {
        const chosen = value.includes(account.id);
        const wrong = chosen && invalid.includes(account.id);
        return (
          <button
            key={account.id}
            type="button"
            aria-pressed={chosen}
            aria-invalid={wrong || undefined}
            onClick={() => toggle(account.id)}
            className={clx(
              "txt-compact-small-plus flex h-8 items-center gap-x-1.5 rounded-full px-3 transition-colors",
              "focus-visible:shadow-borders-focus outline-none",
              wrong
                ? "bg-ui-bg-base text-ui-fg-error shadow-borders-error"
                : chosen
                  ? "bg-ui-bg-base text-ui-fg-base shadow-borders-interactive-with-active"
                  : "bg-ui-bg-component text-ui-fg-subtle hover:bg-ui-bg-component-hover",
            )}
          >
            <PlatformIcon type={account.type} size={16} />
            <span className="max-w-[180px] truncate">{account.name}</span>
            {wrong ? (
              <ExclamationCircleSolid className="text-ui-fg-error" />
            ) : (
              chosen && <CheckMini className="text-ui-fg-interactive" />
            )}
          </button>
        );
      })}
    </div>
  );
};
