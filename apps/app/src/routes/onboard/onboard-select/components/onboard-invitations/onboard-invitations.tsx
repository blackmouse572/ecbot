import {
  invitationText,
  useMyInvitationActions,
} from "@/components/invitations/use-my-invitation-actions";
import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { useMyInvitations } from "@/hooks/api/workspace-member";
import { Avatar, Button, Text } from "@medusajs/ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";

// Same curve as the `ease-out` token; motion needs the numbers.
const EASE_OUT = [0.23, 1, 0.32, 1];

/**
 * One card per pending invitation, so an invited person joins with the role
 * the owner chose instead of creating a workspace of their own.
 *
 * The container animates its own height so the form below makes room instead
 * of jumping when invites arrive or are declined.
 */
export const OnboardInvitations = () => {
  const { t } = useTranslation();
  const { invitations } = useMyInvitations();
  const { accept, decline, busyId } = useMyInvitationActions();
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={false}
      animate={{ height: invitations.length > 0 ? "auto" : 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.18, ease: EASE_OUT }}
      className="overflow-hidden"
    >
      <div className="px-4 pt-8 pb-2">
        <ul
          className="flex w-full flex-col gap-2"
          aria-label={t("workspace.invitations.title")}
        >
          <AnimatePresence>
            {invitations.map((invitation, index) => {
              const busy = busyId === invitation.id;
              const enterDelay = reduceMotion ? 0 : Math.min(index, 4) * 0.04;

              return (
                <motion.li
                  key={invitation.id}
                  layout
                  initial={
                    reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    reduceMotion
                      ? {
                          opacity: 0,
                          transition: { duration: 0.15, ease: EASE_OUT },
                        }
                      : {
                          opacity: 0,
                          y: -4,
                          transition: { duration: 0.15, ease: EASE_OUT },
                        }
                  }
                  transition={{
                    duration: 0.18,
                    ease: EASE_OUT,
                    delay: enterDelay,
                    layout: { duration: 0.18, ease: EASE_OUT },
                  }}
                  className="shadow-elevation-card-rest bg-ui-bg-base flex flex-col gap-3 rounded-lg p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-x-3">
                    <Avatar
                      variant="squared"
                      size="small"
                      fallback={getAvatarFallback(invitation.workspace.name)}
                      src={invitation.workspace.avatar ?? undefined}
                    />
                    <Text size="small" leading="compact" className="min-w-0">
                      {invitationText(t, invitation)}
                    </Text>
                  </div>
                  <div className="flex shrink-0 gap-2 self-end sm:self-auto">
                    <Button
                      type="button"
                      size="small"
                      variant="secondary"
                      disabled={!!busyId}
                      onClick={() => decline(invitation)}
                    >
                      {t("workspace.invitations.decline")}
                    </Button>
                    <Button
                      type="button"
                      size="small"
                      isLoading={busy}
                      disabled={!!busyId}
                      onClick={() => accept(invitation)}
                    >
                      {t("workspace.invitations.accept")}
                    </Button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </div>
    </motion.div>
  );
};
