import { Badge } from "@medusajs/ui";
import type { RoleGetResponseDto } from "@repo/client";
import { IconStar } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/**
 * Who made a role, in the shop's words: Mặc định for the ones every
 * workspace starts with, Của shop for the ones the owner made (Doop 10c).
 */
export const RoleKindBadge: FC<Pick<RoleGetResponseDto, "type">> = ({
  type,
}) => {
  const { t } = useTranslation();

  if (type === "USER") {
    return (
      <Badge size="2xsmall" color="blue" rounded="full">
        {t("roles.kind.shop")}
      </Badge>
    );
  }

  return (
    <Badge size="2xsmall" rounded="full" className="gap-x-1">
      <IconStar className="size-3" />
      {t("roles.kind.builtIn")}
    </Badge>
  );
};
