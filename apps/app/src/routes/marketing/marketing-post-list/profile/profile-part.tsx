import { useMarketingProfile } from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { FormSkeleton } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { PostPart } from "../../types";
import { CompetitorsPart } from "./competitors-part";
import { MessagesPart } from "./messages-part";
import { ProfileDraft } from "./profile-draft";
import { VoicePart } from "./voice-part";

type Props = { part: Exclude<PostPart, "calendar"> };

/** A Bài đăng content tab, read from the shop's content profile. */
export const ProfilePart: FC<Props> = ({ part }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { profile, isLoading, isError, error } =
    useMarketingProfile(workspaceSlug);

  if (isError) {
    throw error;
  }
  if (isLoading || !profile) {
    return <FormSkeleton label={t("general.loading")} />;
  }
  const Part =
    part === "messages"
      ? MessagesPart
      : part === "voice"
        ? VoicePart
        : CompetitorsPart;
  return (
    <>
      <ProfileDraft profile={profile} />
      <Part profile={profile} />
    </>
  );
};
