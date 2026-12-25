import { Text } from "@medusajs/ui";
import { IconPencil, IconSend, IconSparkles } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { PostPart } from "../../types";

type Props = { part: Exclude<PostPart, "calendar"> };

const WRITERS = [
  { key: "suggest", Icon: IconSparkles },
  { key: "compose", Icon: IconPencil },
  { key: "send", Icon: IconSend },
] as const;

/** What a content tab is for, and which AI writers read it. */
export const ProfileIntro: FC<Props> = ({ part }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" className="text-ui-fg-subtle">
        {t(`marketing.profile.intro.${part}`)}
      </Text>
      <div className="flex flex-wrap items-center gap-1.5">
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("marketing.profile.usedBy")}
        </Text>
        {WRITERS.map(({ key, Icon }) => (
          <span
            key={key}
            className="bg-ui-bg-subtle text-ui-fg-subtle txt-compact-xsmall flex items-center gap-x-1 rounded-md px-1.5 py-0.5"
          >
            <Icon className="size-3.5" />
            {t(`marketing.profile.writers.${key}`)}
          </span>
        ))}
      </div>
    </div>
  );
};
