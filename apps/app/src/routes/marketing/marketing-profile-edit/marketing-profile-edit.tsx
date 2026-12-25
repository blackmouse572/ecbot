import { RouteDrawer } from "@/components/modals";
import { useMarketingProfile } from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading } from "@medusajs/ui";
import { FormSkeleton } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router-dom";
import { MARKETING_PROFILE_SECTIONS } from "../constants";
import type { ProfileSection } from "../types";
import { CompetitorForm } from "./competitor-form";
import { DatesForm } from "./dates-form";
import { FactsForm } from "./facts-form";
import { MessagesForm } from "./messages-form";
import { PillarsForm } from "./pillars-form";
import { SamplesForm } from "./samples-form";
import { VoiceForm } from "./voice-form";

const isSection = (section?: string): section is ProfileSection =>
  MARKETING_PROFILE_SECTIONS.some((key) => key === section);

/** posts/profile/:section: edits one part of the content profile. */
export const MarketingProfileEdit = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { section } = useParams();
  const [searchParams] = useSearchParams();
  const { profile, isLoading, isError, error } =
    useMarketingProfile(workspaceSlug);

  if (isError) {
    throw error;
  }
  if (!isSection(section)) {
    throw new Response("Not found", { status: 404 });
  }
  // ?i= picks a saved competitor; none (or a stale one) adds a new one.
  const index = Number(searchParams.get("i"));
  const competitor =
    section === "competitor" && searchParams.has("i")
      ? profile?.competitors[index]
      : undefined;
  const title =
    section === "competitor"
      ? competitor
        ? t("marketing.profile.drawer.competitorEdit")
        : t("marketing.profile.competitor.add")
      : t(`marketing.profile.drawer.${section}`);

  return (
    <RouteDrawer>
      <RouteDrawer.Header>
        <RouteDrawer.Title asChild>
          <Heading>{title}</Heading>
        </RouteDrawer.Title>
        <RouteDrawer.Description className="sr-only">
          {t("marketing.profile.drawer.description")}
        </RouteDrawer.Description>
      </RouteDrawer.Header>
      {isLoading || !profile ? (
        <RouteDrawer.Body className="p-6">
          <FormSkeleton label={t("general.loading")} />
        </RouteDrawer.Body>
      ) : section === "messages" ? (
        <MessagesForm profile={profile} />
      ) : section === "pillars" ? (
        <PillarsForm profile={profile} />
      ) : section === "voice" ? (
        <VoiceForm profile={profile} />
      ) : section === "samples" ? (
        <SamplesForm profile={profile} />
      ) : section === "facts" ? (
        <FactsForm profile={profile} />
      ) : section === "dates" ? (
        <DatesForm profile={profile} />
      ) : (
        <CompetitorForm
          profile={profile}
          index={competitor ? index : undefined}
        />
      )}
    </RouteDrawer>
  );
};
