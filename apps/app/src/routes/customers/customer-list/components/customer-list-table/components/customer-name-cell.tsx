import { CustomerAvatar } from "@/components/common/customer-avatar";
import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import {
  PlatformIcon,
  type AccountType,
} from "@/components/platform-icon/platform-icon";
import type { CustomerGetResponseDto } from "@/hooks/api";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  customer: Pick<CustomerGetResponseDto, "name" | "phone" | "channels"> & {
    /** Fixes the generated face. */
    id?: string;
  };
};

/** Tên: avatar with the first channel's logo, the name, the phone under it. */
export const CustomerNameCell: FC<Props> = ({ customer }) => {
  const { t } = useTranslation();
  const name = customer.name || t("customers.list.unnamed");
  // SAFETY: `channels` holds account types, typed as strings by the DTO.
  const channel = customer.channels?.[0] as AccountType | undefined;

  return (
    <div className="flex min-w-0 items-center gap-x-3">
      <div className="relative shrink-0">
        <CustomerAvatar
          seed={customer.id}
          variant="rounded"
          size="small"
          fallback={getAvatarFallback(customer.name ?? undefined, {
            upperCase: true,
          })}
        />
        {channel && (
          <PlatformIcon
            type={channel}
            size={14}
            className="ring-ui-bg-base absolute -bottom-0.5 -right-0.5 ring-2"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-col">
        <Text size="small" weight="plus" className="truncate">
          {name}
        </Text>
        <Text size="small" className="text-ui-fg-subtle truncate tabular-nums">
          {customer.phone || t("customers.list.noPhone")}
        </Text>
      </div>
    </div>
  );
};
