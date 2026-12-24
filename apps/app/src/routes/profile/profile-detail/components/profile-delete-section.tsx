import {
  Button,
  Container,
  Heading,
  Text,
  toast,
  usePrompt,
} from "@medusajs/ui";
import type { ProfileGeneralSectionProps } from "./profile-general-section";
import { useTranslation } from "react-i18next";
import { useDeleteProfile } from "@/hooks/api";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";

export const ProfileDeleteSection = ({ user }: ProfileGeneralSectionProps) => {
  const { t } = useTranslation();
  const { deleteProfile } = useDeleteProfile();
  const promt = usePrompt();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const handleDeleteProfile = () => {
    promt({
      title: t("profile.deleteProfile.confirm.title"),
      description: t("profile.deleteProfile.confirm.description"),
      variant: "danger",
      confirmText: t("profile.deleteProfile.confirm.confirmButton"),
      verificationText: user.email,
      verificationInstruction: t("general.typeToConfirm"),
      cancelText: t("actions.cancel"),
    }).then((confirmed) => {
      if (!confirmed) return;
      return toast.promise(deleteProfile, {
        loading: t("profile.deleteProfile.confirm.loading"),
        success: t("profile.deleteProfile.confirm.success"),
        error: t("profile.deleteProfile.confirm.error"),
      });
    });
  };

  return (
    <Container className="divide-y border border-ui-border-danger p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4 max-sm:px-4">
        <div>
          <Heading>{t("profile.deleteProfile.domain")}</Heading>
          <Text className="text-ui-fg-subtle" size="small">
            {t("profile.deleteProfile.description")}
          </Text>
        </div>
        {isPhone ? (
          <Button
            variant="transparent"
            size="small"
            className="text-ui-fg-error shrink-0"
            onClick={handleDeleteProfile}
          >
            {t("actions.delete")}
          </Button>
        ) : (
          <Button variant="danger" onClick={handleDeleteProfile}>
            {t("profile.deleteProfile.confirm.confirmButton")}
          </Button>
        )}
      </div>
    </Container>
  );
};
