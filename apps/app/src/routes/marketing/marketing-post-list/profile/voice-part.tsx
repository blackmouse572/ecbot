import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { Badge, Text } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ProfileCard } from "./profile-card";
import { ProfileEmpty } from "./profile-empty";
import { ProfileIntro } from "./profile-intro";

type Props = { profile: MarketingProfileGetResponseDto };

/** Giọng thương hiệu: how posts sound, the words, and the fixed facts. */
export const VoicePart: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { voice, facts } = profile;
  const address =
    voice?.addressSelf && voice.addressCustomer
      ? t("marketing.profile.voice.addressValue", {
          self: voice.addressSelf,
          customer: voice.addressCustomer,
        })
      : null;
  const factRows = (
    ["hotline", "link", "address", "neverMention"] as const
  ).filter((key) => facts?.[key]);

  return (
    <div className="flex flex-col gap-y-3">
      <ProfileIntro part="voice" />
      {profile.voiceFromAgent && (
        <Text size="small" className="text-ui-fg-subtle">
          {t("marketing.profile.voice.fromAgent", {
            agent: profile.voiceFromAgent,
          })}
        </Text>
      )}
      <ProfileCard title={t("marketing.profile.voice.howTitle")} edit="voice">
        {voice ? (
          <dl className="flex flex-col divide-y">
            <Row label={t("marketing.profile.voice.address")}>
              {address ?? "-"}
            </Row>
            <Row label={t("marketing.profile.voice.formality")}>
              {voice.formality
                ? t(`agentBuilder.formality.${voice.formality}`)
                : "-"}
            </Row>
            <Row label={t("marketing.profile.voice.personality")}>
              {voice.personality.length
                ? voice.personality
                    .map((id) => t(`agentBuilder.personality.${id}`))
                    .join(", ")
                : "-"}
            </Row>
            <Row label={t("marketing.profile.voice.emoji")}>
              {t(
                `marketing.profile.voice.emojiValue.${voice.emoji ? "yes" : "no"}`,
              )}
            </Row>
          </dl>
        ) : (
          <ProfileEmpty text={t("marketing.profile.voice.empty")} />
        )}
      </ProfileCard>
      <ProfileCard title={t("marketing.profile.voice.wordsTitle")} edit="voice">
        <dl className="flex flex-col divide-y">
          <Row label={t("marketing.profile.voice.use")}>
            <Words words={voice?.use ?? []} color="green" />
          </Row>
          <Row label={t("marketing.profile.voice.avoid")}>
            <Words words={voice?.avoid ?? []} color="red" />
          </Row>
        </dl>
      </ProfileCard>
      <ProfileCard title={t("marketing.profile.voice.pairTitle")} edit="voice">
        {voice?.right || voice?.wrong ? (
          <div className="grid gap-3 px-6 py-4 sm:grid-cols-2">
            <Example
              label={t("marketing.profile.voice.right")}
              text={voice.right}
              className="text-ui-tag-green-text"
            />
            <Example
              label={t("marketing.profile.voice.wrong")}
              text={voice.wrong}
              className="text-ui-tag-red-text"
            />
          </div>
        ) : (
          <ProfileEmpty text={t("marketing.profile.voice.pairEmpty")} />
        )}
      </ProfileCard>
      <ProfileCard
        title={t("marketing.profile.samples.title")}
        badge={
          <Badge size="2xsmall" color="grey" className="tabular-nums">
            {voice?.samples.length ?? 0}
          </Badge>
        }
        edit="samples"
      >
        {voice?.samples.length ? (
          <ul className="flex flex-col divide-y">
            {voice.samples.map((sample) => (
              <li key={sample} className="px-6 py-3">
                <Text
                  size="small"
                  className="text-ui-fg-base line-clamp-3 whitespace-pre-line"
                >
                  {sample}
                </Text>
              </li>
            ))}
          </ul>
        ) : (
          <ProfileEmpty text={t("marketing.profile.samples.empty")} />
        )}
      </ProfileCard>
      <ProfileCard title={t("marketing.profile.facts.title")} edit="facts">
        {factRows.length ? (
          <dl className="flex flex-col divide-y">
            {factRows.map((key) => (
              <Row key={key} label={t(`marketing.profile.facts.${key}`)}>
                {facts?.[key]}
              </Row>
            ))}
          </dl>
        ) : (
          <ProfileEmpty text={t("marketing.profile.facts.empty")} />
        )}
      </ProfileCard>
    </div>
  );
};

const Row: FC<{ label: string; children: ReactNode }> = ({
  label,
  children,
}) => (
  <div className="grid grid-cols-[minmax(0,140px)_1fr] gap-3 px-6 py-3">
    <dt className="txt-compact-small text-ui-fg-subtle">{label}</dt>
    <dd className="txt-compact-small text-ui-fg-base min-w-0 break-words">
      {children}
    </dd>
  </div>
);

const Words: FC<{ words: string[]; color: "green" | "red" }> = ({
  words,
  color,
}) =>
  words.length ? (
    <div className="flex flex-wrap gap-1">
      {words.map((word) => (
        <Badge key={word} size="2xsmall" color={color}>
          {word}
        </Badge>
      ))}
    </div>
  ) : (
    <>-</>
  );

const Example: FC<{
  label: string;
  text?: string | null;
  className: string;
}> = ({ label, text, className }) => (
  <div className="bg-ui-bg-subtle flex flex-col gap-y-1 rounded-lg p-3">
    <Text size="xsmall" weight="plus" className={className}>
      {label}
    </Text>
    <Text size="small" className="text-ui-fg-base whitespace-pre-line">
      {text || "-"}
    </Text>
  </div>
);
