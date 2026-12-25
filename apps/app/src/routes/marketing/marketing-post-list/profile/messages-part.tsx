import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PillarBars } from "./pillar-bars";
import { ProfileEmpty as Empty } from "./profile-empty";
import { ProfileCard } from "./profile-card";
import { ProfileIntro } from "./profile-intro";
import { SourceBadge } from "./source-badge";

type Props = { profile: MarketingProfileGetResponseDto };

/** Thông điệp: what every post should get across, and the mix of topics. */
export const MessagesPart: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-y-3">
      <ProfileIntro part="messages" />
      <ProfileCard
        title={t("marketing.profile.messages.title")}
        edit="messages"
      >
        {profile.messages.length ? (
          <ol className="flex flex-col divide-y">
            {profile.messages.map((message, index) => (
              <li
                key={message.text}
                className="flex items-start gap-x-3 px-6 py-3"
              >
                <span className="text-ui-fg-muted txt-compact-small tabular-nums">
                  {index + 1}
                </span>
                <Text size="small" className="text-ui-fg-base flex-1">
                  {message.text}
                </Text>
                <SourceBadge source={message.source} />
              </li>
            ))}
          </ol>
        ) : (
          <Empty text={t("marketing.profile.messages.empty")} />
        )}
      </ProfileCard>
      <ProfileCard title={t("marketing.profile.pillars.title")} edit="pillars">
        {profile.pillars.length ? (
          <PillarBars pillars={profile.pillars} />
        ) : (
          <Empty text={t("marketing.profile.pillars.empty")} />
        )}
      </ProfileCard>
    </div>
  );
};
