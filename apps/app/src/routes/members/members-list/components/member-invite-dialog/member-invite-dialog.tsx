import { useInviteUser, useWorkspace } from "@/hooks/api";
import { readApiError } from "@/libs/api-error";
import { XMark } from "@medusajs/icons";
import {
  Button,
  Heading,
  IconButton,
  Label,
  Select,
  Text,
  toast,
} from "@medusajs/ui";
import { IconClipboard, IconClipboardCheckFilled } from "@tabler/icons-react";
import { Dialog } from "radix-ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { useCopyToClipboard } from "usehooks-ts";
import { useInvitableRoles } from "../../../hooks/use-invitable-roles";
import { useRoleLabel } from "../../../hooks/use-role-label";
import { EmailChipsInput } from "./email-chips-input";

const COPIED_FEEDBACK_MS = 2000;

type MemberInviteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Mời thành viên: a few emails and one role, then one invite each (S9). */
export const MemberInviteDialog: FC<MemberInviteDialogProps> = ({
  open,
  onOpenChange,
}) => (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
      <Dialog.Content className="bg-ui-bg-base shadow-elevation-modal fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[480px] -translate-1/2 flex-col overflow-hidden rounded-lg outline-none">
        {open && <InviteForm onDone={() => onOpenChange(false)} />}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

const InviteForm: FC<{ onDone: () => void }> = ({ onDone }) => {
  const { t } = useTranslation();
  const roleLabel = useRoleLabel();
  const { workspace } = useWorkspace();
  const { roles, defaultRoleId } = useInvitableRoles();
  const inviteUser = useInviteUser();
  const [, copyToClipboard] = useCopyToClipboard();
  const [emails, setEmails] = useState<string[]>([]);
  const [roleId, setRoleId] = useState<string>();
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const role = roleId ?? defaultRoleId;
  const code = workspace?.invitationCode;

  const send = async () => {
    setSending(true);
    const results = await Promise.all(
      emails.map((invitedEmail) =>
        inviteUser
          .mutateAsync({ invitedEmail, roleId: role })
          .then(() => null)
          .catch((error: unknown) => ({
            email: invitedEmail,
            reason:
              readApiError(error).message ??
              t("errorBoundary.internalServerErrorMessage"),
          })),
      ),
    );
    setSending(false);
    const failed = results.filter((result) => result !== null);
    const sent = emails.length - failed.length;

    if (sent) {
      toast.success(t("members.inviteMember.sent", { count: sent }));
    }
    if (!failed.length) {
      onDone();
      return;
    }
    // Keep only what did not go out, so it can be fixed and sent again.
    setEmails(failed.map((item) => item.email));
    failed.forEach((item) => toast.error(`${item.email}: ${item.reason}`));
  };

  const copyCode = () => {
    if (!code) return;
    copyToClipboard(code).then(() => {
      toast.success(t("members.inviteMember.inviteCode.copySuccess"));
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    });
  };

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (emails.length && !sending) send();
      }}
    >
      <div className="flex items-center justify-between gap-x-4 border-b px-6 py-4">
        <Dialog.Title asChild>
          <Heading level="h2">{t("members.inviteMember.title")}</Heading>
        </Dialog.Title>
        <Dialog.Description className="sr-only">
          {t("members.inviteMember.title")}
        </Dialog.Description>
        <Dialog.Close asChild>
          <IconButton
            size="small"
            variant="transparent"
            type="button"
            aria-label={t("actions.close")}
          >
            <XMark />
          </IconButton>
        </Dialog.Close>
      </div>

      <div className="flex flex-col gap-y-5 px-6 py-5">
        <div className="flex flex-col gap-y-2">
          <Label htmlFor="invite-emails" size="small" weight="plus">
            {t("fields.email")}
          </Label>
          <EmailChipsInput
            id="invite-emails"
            value={emails}
            onChange={setEmails}
            placeholder={t("members.inviteMember.placeholder")}
          />
        </div>
        <div className="flex flex-col gap-y-2">
          <Label id="invite-role" size="small" weight="plus">
            {t("fields.role")}
          </Label>
          <Select value={role} onValueChange={setRoleId}>
            <Select.Trigger aria-labelledby="invite-role">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {roles.map((item) => (
                <Select.Item key={item.id} value={item.id}>
                  {roleLabel(item).label}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
        {code && (
          <div className="flex items-center gap-x-1">
            <Text size="small" className="text-ui-fg-subtle">
              {t("members.inviteMember.inviteCode.title")}:{" "}
              <span className="text-ui-fg-base txt-compact-small-plus">
                {code}
              </span>
            </Text>
            <IconButton
              size="small"
              variant="transparent"
              type="button"
              aria-label={t("members.inviteMember.inviteCode.copy")}
              onClick={copyCode}
              className={copied ? "text-ui-tag-green-icon" : ""}
            >
              {copied ? (
                <IconClipboardCheckFilled size={14} />
              ) : (
                <IconClipboard size={14} />
              )}
            </IconButton>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-x-2 border-t px-6 py-4">
        <Dialog.Close asChild>
          <Button size="small" variant="secondary" type="button">
            {t("actions.cancel")}
          </Button>
        </Dialog.Close>
        <Button
          size="small"
          type="submit"
          disabled={!emails.length}
          isLoading={sending}
        >
          {t("members.inviteMember.send", { count: emails.length })}
        </Button>
      </div>
    </form>
  );
};
