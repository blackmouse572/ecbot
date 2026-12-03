import { useLinkAccount } from "@/hooks/api/accounts";
import type { MarketingPostTargetResponseDto } from "@/hooks/api/marketing-posts";
import { useOAuthLogin } from "@/hooks/use-oauth-login";
import { Button, toast } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_POST_ENABLE_PLATFORM } from "../../constants";

type Props = {
  target: MarketingPostTargetResponseDto;
  platform: (typeof MARKETING_POST_ENABLE_PLATFORM)[keyof typeof MARKETING_POST_ENABLE_PLATFORM];
};

/**
 * Bật đăng bài: the same sign-in as Kênh, also asking to publish posts. The
 * new sign-in refreshes the account, so Thử lại can then post there.
 */
export const EnablePostingButton: FC<Props> = ({ target, platform }) => {
  const { t } = useTranslation();
  const link = useLinkAccount();
  const { handleLinkClick } = useOAuthLogin(platform, {
    publish: true,
    onSuccess: async ({ code }) => {
      try {
        await link.mutateAsync({ code, platform });
        toast.success(
          t("marketing.posts.enable.done", { name: target.accountName }),
        );
      } catch {
        toast.error(t("marketing.posts.enable.failed"));
      }
    },
    onError: (err) =>
      toast.error(
        err === "popup-blocked"
          ? t("agentBuilder.ui.connectFailed")
          : t("accounts.link.error", { error: err }),
      ),
  });

  return (
    <Button
      size="small"
      variant="secondary"
      onClick={handleLinkClick}
      isLoading={link.isPending}
    >
      {t("marketing.posts.enable.action")}
    </Button>
  );
};
