import { EllipsisHorizontal } from "@medusajs/icons";
import { IconButton, Text } from "@medusajs/ui";
import type { InvitationListResponseDto } from "@repo/client";
import { IconCheck, IconCopy, IconX } from "@tabler/icons-react";
import { useState, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";
import { useInvitableRoles } from "../../../hooks/use-invitable-roles";
import { useRoleLabel } from "../../../hooks/use-role-label";
import { useInvitationActions } from "./use-invitation-actions";

const SheetButton: FC<{
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
  pressed?: boolean;
}> = ({ onClick, children, danger, pressed }) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={onClick}
    className={
      danger
        ? "txt-compact-small-plus text-ui-fg-error hover:bg-ui-bg-base-hover flex h-10 w-full items-center gap-x-2 rounded-md px-2 text-left"
        : "txt-compact-small text-ui-fg-base hover:bg-ui-bg-base-hover flex h-10 w-full items-center gap-x-2 rounded-md px-2 text-left"
    }
  >
    {children}
  </button>
);

/** Phones: ⋯ on an invitation opens its role and actions in a bottom sheet. */
export const InvitationSheet: FC<{ invitation: InvitationListResponseDto }> = ({
  invitation,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { roles } = useInvitableRoles();
  const roleLabel = useRoleLabel();
  const { changeRole, copyLink, revoke } = useInvitationActions(invitation);

  const run = (action: () => unknown) => () => {
    setOpen(false);
    void action();
  };

  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <Drawer.Trigger asChild>
        <IconButton
          size="small"
          variant="transparent"
          aria-label={t("members.pending.invitationActions", {
            email: invitation.inviteeEmail,
          })}
        >
          <EllipsisHorizontal />
        </IconButton>
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        <Drawer.Content
          aria-describedby={undefined}
          className="bg-ui-bg-base fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl outline-none"
        >
          <Drawer.Handle className="bg-ui-border-strong! mt-2 shrink-0" />
          <Drawer.Title className="txt-compact-medium-plus text-ui-fg-base truncate px-4 pb-1 pt-3">
            {invitation.inviteeEmail}
          </Drawer.Title>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            <div role="group" aria-labelledby={`${invitation.id}-role`}>
              <Text
                id={`${invitation.id}-role`}
                size="xsmall"
                weight="plus"
                leading="compact"
                className="text-ui-fg-muted px-2 pb-1 pt-2"
              >
                {t("members.detail.changeRole")}
              </Text>
              {roles.map((role) => {
                const picked = role.id === invitation.role;
                return (
                  <SheetButton
                    key={role.id}
                    pressed={picked}
                    onClick={run(() => !picked && changeRole(role.id))}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {roleLabel(role).label}
                    </span>
                    {picked && (
                      <IconCheck size={16} className="text-ui-fg-interactive" />
                    )}
                  </SheetButton>
                );
              })}
            </div>
            <div className="border-ui-border-base mt-2 border-t pt-2">
              <SheetButton onClick={run(copyLink)}>
                <IconCopy size={16} className="text-ui-fg-subtle" />
                {t("members.pending.copyLink")}
              </SheetButton>
              <SheetButton danger onClick={run(revoke)}>
                <IconX size={16} />
                {t("members.pending.revoke")}
              </SheetButton>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
