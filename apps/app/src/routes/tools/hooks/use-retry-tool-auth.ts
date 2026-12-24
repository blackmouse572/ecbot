import { useReauth } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { COMPOSIO_RETURN_TO_KEY } from "@/utils/origin-agent";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";

/**
 * Signs a marketplace tool in again: sends the owner to the provider and
 * brings them back to the page they started on. A toolkit with no sign-in
 * finishes at once.
 */
export const useRetryToolAuth = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { reauth, isPending } = useReauth(workspaceSlug);

  const retry = async (toolId: string) => {
    try {
      const callbackUrl = `${window.location.origin}/${workspaceSlug}/tools/marketplace/callback`;
      const res = await reauth({ toolId, callbackUrl });
      const data = (res?.data as { data?: { redirectUrl?: string } })?.data;
      const redirectUrl = data?.redirectUrl;
      if (!redirectUrl) {
        // No-auth toolkit: install completed inline
        toast.success(t("tools.marketplace.installSuccessToast"));
        return;
      }
      // Store return-to for post-OAuth navigation
      // sessionId is already embedded in callbackUrl by the backend (?sessionId=...)
      sessionStorage.setItem(COMPOSIO_RETURN_TO_KEY, window.location.href);
      window.location.href = redirectUrl;
    } catch {
      toast.error(t("tools.marketplace.installErrorToast"));
    }
  };

  return { retry, isPending };
};
