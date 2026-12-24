import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import {
  useApproveJoinRequest,
  useRejectJoinRequest,
} from "@/hooks/api/join-requests";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { XMark } from "@medusajs/icons";
import { Avatar, Button, Text, toast, usePrompt } from "@medusajs/ui";
import type { RequestListResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PENDING_ROW_CLASS } from "./constants";

/** Someone who asked to join: who, when, their note; Phê duyệt or Từ chối. */
export const PendingJoinRequestRow: FC<{ request: RequestListResponseDto }> = ({
  request,
}) => {
  const { t } = useTranslation();
  const { getDay } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const prompt = usePrompt();
  const { mutateAsync: approve } = useApproveJoinRequest();
  const { mutateAsync: reject } = useRejectJoinRequest();
  const { name, email, avatar } = request.requestFrom;
  const date = getDay(request.createdAt);

  const handleApprove = () =>
    toast.promise(approve(request.id), {
      loading: t("members.joinRequests.approve.loading"),
      success: t("members.joinRequests.approve.success"),
      error: t("errorBoundary.internalServerErrorMessage"),
    });

  const handleReject = async () => {
    const confirmed = await prompt({
      title: t("members.pending.reject.title", { name }),
      description: t("members.pending.reject.description", { name }),
      variant: "danger",
      confirmText: t("members.pending.reject.action"),
      cancelText: t("actions.cancel"),
    });
    if (!confirmed) return;

    toast.promise(reject(request.id), {
      loading: t("members.pending.reject.loading"),
      success: t("members.pending.reject.success"),
      error: t("errorBoundary.internalServerErrorMessage"),
    });
  };

  const approveButton = (
    <Button
      size="small"
      variant="secondary"
      onClick={() => void handleApprove()}
    >
      {t("members.joinRequests.approve.action")}
    </Button>
  );

  return (
    <div className={PENDING_ROW_CLASS}>
      <div className="flex min-w-0 flex-1 items-start gap-x-3 sm:items-center">
        <Avatar size="small" src={avatar} fallback={getAvatarFallback(name)} />
        <div className="flex min-w-0 flex-col">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="truncate"
          >
            {name}
          </Text>
          <Text
            size="xsmall"
            leading="compact"
            className="text-ui-fg-subtle truncate"
          >
            {isPhone
              ? t("members.pending.joinRequestShort", { date })
              : t("members.pending.joinRequest", { email, date })}
          </Text>
          {request.reason && (
            <Text
              size="xsmall"
              leading="compact"
              className="text-ui-fg-muted sm:truncate"
            >
              {request.reason}
            </Text>
          )}
          {isPhone && <div className="mt-2">{approveButton}</div>}
        </div>
      </div>
      {!isPhone && (
        <>
          <span />
          <span className="justify-self-end">{approveButton}</span>
        </>
      )}
      <ActionMenu
        groups={[
          {
            actions: [
              {
                icon: <XMark />,
                label: t("members.pending.reject.action"),
                onClick: () => void handleReject(),
              },
            ],
          },
        ]}
      />
    </div>
  );
};
