import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { PencilSquare } from "@medusajs/icons";
import {
  Avatar,
  Button,
  Container,
  Heading,
  IconButton,
  Text,
} from "@medusajs/ui";
import type { UserProfileResponseDto } from "@repo/client";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export type ProfileGeneralSectionProps = {
  user: UserProfileResponseDto;
};

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-2 items-center px-6 py-4 max-sm:flex max-sm:flex-col max-sm:items-start max-sm:gap-y-0.5 max-sm:px-4 max-sm:py-3">
    <Text
      size="small"
      leading="compact"
      weight="plus"
      className="max-sm:text-ui-fg-subtle max-sm:font-normal"
    >
      {label}
    </Text>
    <Text size="small" leading="compact" asChild>
      <div>{children}</div>
    </Text>
  </div>
);

/** Hồ sơ (10h): the photo shows at once, one Chỉnh sửa button, no status. */
export const ProfileGeneralSection = ({ user }: ProfileGeneralSectionProps) => {
  const { t } = useTranslation();
  const { getFullDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const { name, username, email, country, signUpDate, mobileNumber } = user;
  const displayName = username ? `${name || "-"} (${username})` : name || "-";
  const avatar = (
    <Avatar
      src={user.photo?.cdnUrl ?? user.avatar ?? undefined}
      fallback={(name || email).charAt(0).toUpperCase()}
      size={isPhone ? "large" : "base"}
    />
  );
  const details = (
    <>
      <Row label={t("profile.fields.country")}>{country.name}</Row>
      <Row label={t("profile.fields.phone")}>{mobileNumber?.number || "-"}</Row>
      <Row label={t("profile.fields.signUpDate")}>
        {getFullDate({ date: signUpDate })}
      </Row>
    </>
  );

  if (isPhone) {
    return (
      <Container className="divide-y p-0">
        <div className="flex items-center gap-x-3 px-4 py-4">
          {avatar}
          <div className="flex min-w-0 flex-1 flex-col">
            <Heading level="h2" className="truncate">
              {displayName}
            </Heading>
            <Text size="small" className="text-ui-fg-subtle truncate">
              {email}
            </Text>
          </div>
          <IconButton asChild size="small" className="shrink-0">
            <Link to="edit" aria-label={t("actions.edit")}>
              <PencilSquare />
            </Link>
          </IconButton>
        </div>
        {details}
      </Container>
    );
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading>{t("profile.domain")}</Heading>
        <Button asChild variant="secondary" size="small">
          <Link to="edit">{t("actions.edit")}</Link>
        </Button>
      </div>
      <Row label={t("profile.fields.avatar")}>{avatar}</Row>
      <Row label={t("fields.name")}>{displayName}</Row>
      <Row label={t("fields.email")}>{email}</Row>
      {details}
    </Container>
  );
};
