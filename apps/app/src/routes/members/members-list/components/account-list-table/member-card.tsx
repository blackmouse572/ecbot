import { useDate } from "@/hooks/use-date";
import type { WorkspaceMemberListResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MembersNameCell } from "./member-name-cell";
import { MembersRoleCell } from "./member-role-cell";
import { MemberRowActions } from "./member-row-actions";

type Props = { member: WorkspaceMemberListResponseDto; isSelf: boolean };

/** Phones (Doop 10i): who, when they were last active, their role and ⋯. */
export const MemberCard: FC<Props> = ({ member, isSelf }) => {
  const { t } = useTranslation();
  const { getDay } = useDate();

  return (
    <div className="flex items-center gap-x-2">
      <div className="min-w-0 flex-1">
        <MembersNameCell
          member={member}
          isSelf={isSelf}
          detail={
            member.lastActiveAt
              ? t("members.list.activeOn", {
                  date: getDay(member.lastActiveAt),
                })
              : member.user.email
          }
        />
      </div>
      <MembersRoleCell size="2xsmall" memberRole={member.role} />
      {/* The card is a link to the member: the menu must not open it. */}
      <div
        className="-my-1 shrink-0"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <MemberRowActions member={member} />
      </div>
    </div>
  );
};
