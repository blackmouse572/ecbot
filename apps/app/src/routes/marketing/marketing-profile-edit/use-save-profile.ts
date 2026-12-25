import { useRouteModal } from "@/components/modals";
import {
  useUpdateMarketingProfile,
  type MarketingProfileUpdateRequestDto,
} from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";

/** Saves one part of the profile, then closes the drawer with a toast. */
export const useSaveProfile = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { handleSuccess } = useRouteModal();
  const update = useUpdateMarketingProfile(workspaceSlug);

  const save = async (body: MarketingProfileUpdateRequestDto) => {
    try {
      await update.mutateAsync(body);
      toast.success(t("marketing.profile.saved"));
      handleSuccess();
    } catch (error) {
      toast.error(readApiError(error).message ?? t("marketing.profile.error"));
    }
  };
  return { save, isPending: update.isPending };
};
