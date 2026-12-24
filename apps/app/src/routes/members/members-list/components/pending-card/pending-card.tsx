import { Dither } from "@/components/common/dither/dither";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Badge, Container, Heading } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { usePendingTeam } from "../../../hooks/use-pending-team";
import { PendingInvitationRow } from "./pending-invitation-row";
import { PendingJoinRequestRow } from "./pending-join-request-row";

/**
 * Đang chờ (Doop 10b): open invitations and join requests on top of Đội ngũ,
 * only when there are some. Only the owner sees it.
 */
export const PendingCard = () => {
  const { t } = useTranslation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { invitations, joinRequests, count } = usePendingTeam();

  if (!count) return null;

  return (
    <Container className="relative isolate p-0">
      <Dither tone="blue" rx={isPhone ? 220 : 380} ry={isPhone ? 44 : 56} />
      <div className="divide-y">
        <div className="px-6 py-4 max-sm:px-4">
          <Heading level="h2" className="flex items-center gap-x-2">
            {t("members.pending.title")}
            <Badge size="2xsmall" rounded="full">
              {count}
            </Badge>
          </Heading>
        </div>
        {invitations.map((invitation) => (
          <PendingInvitationRow key={invitation.id} invitation={invitation} />
        ))}
        {joinRequests.map((request) => (
          <PendingJoinRequestRow key={request.id} request={request} />
        ))}
      </div>
    </Container>
  );
};
