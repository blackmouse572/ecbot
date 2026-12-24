import type { SkillListResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = { skill: SkillListResponseDto };

/** One of the shop's skills on a phone (Doop 08h): name, agents, when to use. */
export const SkillCard: FC<Props> = ({ skill }) => {
  const { t } = useTranslation();
  const used = skill.chatbotCount ?? 0;

  return (
    <div className="flex min-w-0 flex-col gap-y-1">
      <div className="flex min-w-0 items-center gap-x-2">
        <span className="txt-compact-small-plus min-w-0 flex-1 truncate">
          {skill.name}
        </span>
        <span
          className={
            used > 0
              ? "txt-compact-xsmall text-ui-fg-subtle"
              : "txt-compact-xsmall text-ui-fg-muted"
          }
        >
          {used > 0
            ? t("skills.list.usedBy", { count: used })
            : t("skills.list.notUsed")}
        </span>
      </div>
      {skill.description && (
        <span className="txt-compact-xsmall text-ui-fg-subtle truncate">
          {skill.description}
        </span>
      )}
    </div>
  );
};
