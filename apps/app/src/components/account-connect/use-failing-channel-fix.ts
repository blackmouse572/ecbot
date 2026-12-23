import { channelOf } from "@/components/platform-icon/channel-catalog";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";

type Channel = Pick<AccountGetDetailResponseDto, "id" | "type">;

/**
 * What fixes a channel whose replies keep failing, by who owns the delivery:
 * a channel the shop signed in to is reconnected, an API channel's replies go
 * to the shop's own callback URL, and a website widget or KakaoTalk channel
 * has nothing to renew here (null).
 */
export const useFailingChannelFix = (channel: Channel) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  if (channel.type === "WEBSITE_WIDGET" || channel.type === "KAKAO_CHANNEL") {
    return null;
  }

  if (channel.type === "API_CHANNEL") {
    return {
      to: `/${workspaceSlug}/${ROUTES.Accounts}/${channel.id}/callback-url/edit`,
      label: t("accounts.details.statuses.failing.api.action"),
    };
  }

  return {
    to: `/${workspaceSlug}/${ROUTES.Accounts}/create?platform=${channelOf(channel.type).connectAs}`,
    label: t("accounts.details.statuses.failing.action"),
  };
};
