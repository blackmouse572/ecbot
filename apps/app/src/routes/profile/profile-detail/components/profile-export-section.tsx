import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useExportMyData } from "@/hooks/api";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ArrowDownTray } from "@medusajs/icons";
import { downloadJson } from "@/utils";
import {
  Button,
  Container,
  Heading,
  IconButton,
  Text,
  toast,
} from "@medusajs/ui";
import { useTranslation } from "react-i18next";

export const ProfileExportSection = () => {
  const { t } = useTranslation();
  const { mutateAsync, isPending } = useExportMyData();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const handleExport = () =>
    toast.promise(
      mutateAsync().then((data) => downloadJson(data, "my-data.json")),
      {
        loading: t("profile.exportData.loading"),
        success: t("profile.exportData.success"),
        error: t("profile.exportData.error"),
      },
    );

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4 max-sm:px-4">
        <div>
          <Heading>{t("profile.exportData.domain")}</Heading>
          <Text className="text-ui-fg-subtle" size="small">
            {t("profile.exportData.description")}
          </Text>
        </div>
        {isPhone ? (
          <IconButton
            size="small"
            className="shrink-0"
            aria-label={t("profile.exportData.button")}
            onClick={handleExport}
            disabled={isPending}
          >
            <ArrowDownTray />
          </IconButton>
        ) : (
          <Button
            variant="secondary"
            onClick={handleExport}
            isLoading={isPending}
            disabled={isPending}
          >
            {t("profile.exportData.button")}
          </Button>
        )}
      </div>
    </Container>
  );
};
