import { useDate } from "@/hooks/use-date";
import { PencilSquare } from "@medusajs/icons";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import type { UserProfileResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { UserStatusBadge } from "./user-status-badge";

export type ProfileGeneralSectionProps = {
  user: UserProfileResponseDto;
};
export const ProfileGeneralSection = ({ user }: ProfileGeneralSectionProps) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();

  const { name, username, email, country, signUpDate, status, mobileNumber } =
    user;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading>{t("profile.domain")}</Heading>
          <Text className="text-ui-fg-subtle" size="small">
            {t("profile.manageYourProfileDetails")}
          </Text>
        </div>
        <Button asChild variant="secondary" size="small">
          <Link to="edit">
            <PencilSquare />
            {t("actions.edit")}
          </Link>
        </Button>
      </div>
      <div className="text-ui-fg-subtle grid grid-cols-2 items-center px-6 py-4">
        <Text size="small" leading="compact" weight="plus">
          {t("fields.name")}
        </Text>
        <Text size="small" leading="compact">
          {username ? `${name || "-"} (${username})` : name || "-"}
        </Text>
      </div>
      <div className="grid grid-cols-2 items-center px-6 py-4">
        <Text size="small" leading="compact" weight="plus">
          {t("fields.email")}
        </Text>
        <Text size="small" leading="compact">
          {email}
        </Text>
      </div>
      <div className="grid grid-cols-2 items-center px-6 py-4">
        <Text size="small" leading="compact" weight="plus">
          {t("profile.fields.country")}
        </Text>
        <Text size="small" leading="compact">
          {country.name}
        </Text>
      </div>
      <div className="grid grid-cols-2 items-center px-6 py-4">
        <Text size="small" leading="compact" weight="plus">
          {t("profile.fields.phone")}
        </Text>
        <Text size="small" leading="compact">
          {mobileNumber?.number || "-"}
        </Text>
      </div>
      <div className="grid grid-cols-2 items-center px-6 py-4">
        <Text size="small" leading="compact" weight="plus">
          {t("fields.status")}
        </Text>
        <UserStatusBadge status={status}>
          {t(`profile.status.${status}`)}
        </UserStatusBadge>
      </div>
      <div className="grid grid-cols-2 items-center px-6 py-4">
        <Text size="small" leading="compact" weight="plus">
          {t("profile.fields.signUpDate")}
        </Text>
        <Text size="small" leading="compact">
          {getFullDate({ date: signUpDate, includeTime: true })}
        </Text>
      </div>
    </Container>
  );
};
