import {
  useUpdateTrackedLink,
  type TrackedLinkGetResponseDto,
} from "@/hooks/api/tracked-links";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { Label, Switch, clx, toast } from "@medusajs/ui";
import type { FC, MouseEvent } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  link: Pick<TrackedLinkGetResponseDto, "id" | "status">;
  /** The phone card says Đã dừng in its own line, so the words go unseen. */
  hideLabel?: boolean;
};

/**
 * Đang dùng / Đã dừng, right on a source's row or card. Neither way asks,
 * as the old Ngừng dùng / Dùng lại menu items did not.
 */
export const SourceActiveSwitch: FC<Props> = ({ link, hideLabel }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { mutateAsync, isPending } = useUpdateTrackedLink(
    workspaceSlug,
    link.id,
  );
  const active = link.status === "ACTIVE";
  const switchId = `source-active-${link.id}`;
  // The row and the card link to the source; a tap here only flips it.
  const stay = (event: MouseEvent) => event.stopPropagation();

  const toggle = async () => {
    try {
      await mutateAsync({ status: active ? "STOPPED" : "ACTIVE" });
      toast.success(
        t(
          active
            ? "customerSources.detail.stopped"
            : "customerSources.detail.resumed",
        ),
      );
    } catch (error) {
      toast.error(readApiError(error).message ?? t("customerSources.error"));
    }
  };

  return (
    <div className="flex items-center gap-x-2">
      <Switch
        id={switchId}
        checked={active}
        disabled={isPending}
        onCheckedChange={toggle}
        onClick={stay}
      />
      <Label
        htmlFor={switchId}
        size="small"
        className={clx("whitespace-nowrap", hideLabel && "sr-only")}
        onClick={stay}
      >
        {t(`customerSources.status.${link.status}`)}
      </Label>
    </div>
  );
};
