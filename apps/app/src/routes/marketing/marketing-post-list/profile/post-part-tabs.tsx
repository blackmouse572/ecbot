import { Tabs } from "@medusajs/ui";
import {
  IconCalendar,
  IconChess,
  IconMessageCircle,
  IconTarget,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_POST_PARTS } from "../../constants";
import type { PostPart } from "../../types";

const ICON = {
  calendar: IconCalendar,
  messages: IconTarget,
  voice: IconMessageCircle,
  competitors: IconChess,
} as const;

type Props = { part: PostPart; onChange: (part: PostPart) => void };

/** Bài đăng's top tabs: Lịch, then what the AI writes from. */
export const PostPartTabs: FC<Props> = ({ part, onChange }) => {
  const { t } = useTranslation();
  return (
    // SAFETY: the triggers below are the only values, all PostPart.
    <Tabs value={part} onValueChange={(next) => onChange(next as PostPart)}>
      <Tabs.List className="max-w-full overflow-x-auto p-px">
        {MARKETING_POST_PARTS.map((key) => {
          const Icon = ICON[key];
          return (
            <Tabs.Trigger
              key={key}
              value={key}
              className="shrink-0 gap-x-1.5 whitespace-nowrap"
            >
              <Icon className="size-4 shrink-0" />
              {t(`marketing.profile.parts.${key}`)}
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>
    </Tabs>
  );
};
