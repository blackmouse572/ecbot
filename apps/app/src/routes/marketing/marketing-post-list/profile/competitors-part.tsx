import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { Badge, Button, IconButton, Text } from "@medusajs/ui";
import { IconPencil, IconPlus } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import {
  MARKETING_PROFILE_GAP_COLOR,
  MARKETING_PROFILE_LIMITS,
} from "../../constants";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { competitorKey } from "../../utils";
import { ProfileCard } from "./profile-card";
import { ProfileEmpty } from "./profile-empty";
import { ProfileIntro } from "./profile-intro";

type Props = { profile: MarketingProfileGetResponseDto };

const FIELDS = ["promise", "audience", "price", "delivery"] as const;

/** Đối thủ: what other shops say, and the openings the posts can take. */
export const CompetitorsPart: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  // The tab stays open behind the drawer and after it closes.
  const query = searchParams.toString();
  const state = { restore_params: query };
  const to = (index?: number) => {
    const params = new URLSearchParams(searchParams);
    if (index !== undefined) params.set("i", String(index));
    return { pathname: "profile/competitor", search: params.toString() };
  };
  const { visible } = useUndoableDelete();
  // A deleted competitor hides while its Hoàn tác toast is up; each keeps
  // its saved index for the edit link.
  const competitors = visible(
    profile.competitors.map((competitor, index) => ({
      ...competitor,
      index,
      id: competitorKey(competitor),
    })),
  );
  const gaps = competitors.flatMap((competitor) =>
    competitor.gaps
      .filter((gap) => gap.text)
      .map((gap) => ({ ...gap, competitor: competitor.name })),
  );
  const canAdd = competitors.length < MARKETING_PROFILE_LIMITS.competitors;

  return (
    <div className="flex flex-col gap-y-3">
      <ProfileIntro part="competitors" />
      <ProfileCard title={t("marketing.profile.gaps.title")}>
        {gaps.length ? (
          <ul className="flex flex-col divide-y">
            {gaps.map((gap) => (
              <li
                key={`${gap.competitor}-${gap.text}`}
                className="flex items-start gap-x-3 px-6 py-3"
              >
                <Badge
                  size="2xsmall"
                  color={MARKETING_PROFILE_GAP_COLOR[gap.label]}
                  className="shrink-0"
                >
                  {t(`marketing.profile.gaps.labels.${gap.label}`)}
                </Badge>
                <Text size="small" className="text-ui-fg-base flex-1">
                  {gap.text}
                </Text>
                <Text size="xsmall" className="text-ui-fg-muted shrink-0">
                  {gap.competitor}
                </Text>
              </li>
            ))}
          </ul>
        ) : (
          <ProfileEmpty text={t("marketing.profile.gaps.empty")} />
        )}
      </ProfileCard>
      <ProfileCard
        title={t("marketing.profile.competitor.compare")}
        meta={
          canAdd && (
            <Button size="small" variant="secondary" asChild>
              <Link to={to()} state={state}>
                <IconPlus className="size-4" />
                {t("marketing.profile.competitor.add")}
              </Link>
            </Button>
          )
        }
      >
        {competitors.length ? (
          <div className="overflow-x-auto">
            <table className="txt-compact-small w-full min-w-[560px] table-fixed">
              <thead>
                <tr className="border-b">
                  <th className="text-ui-fg-subtle w-32 px-6 py-3 text-left font-normal">
                    <span className="sr-only">
                      {t("marketing.profile.competitor.field")}
                    </span>
                  </th>
                  {competitors.map((competitor) => (
                    <th
                      key={competitor.name}
                      className="text-ui-fg-base px-3 py-2 text-left font-medium"
                    >
                      <div className="flex items-center gap-x-1">
                        <span className="truncate">{competitor.name}</span>
                        <IconButton
                          size="2xsmall"
                          variant="transparent"
                          asChild
                        >
                          <Link
                            to={to(competitor.index)}
                            state={state}
                            aria-label={t("marketing.profile.edit", {
                              title: competitor.name,
                            })}
                          >
                            <IconPencil className="size-3.5" />
                          </Link>
                        </IconButton>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {FIELDS.map((field) => (
                  <tr key={field}>
                    <th className="text-ui-fg-subtle px-6 py-3 text-left align-top font-normal">
                      {t(`marketing.profile.competitor.${field}`)}
                    </th>
                    {competitors.map((competitor) => (
                      <td
                        key={competitor.name}
                        className="text-ui-fg-base px-3 py-3 align-top break-words"
                      >
                        {competitor[field] || "-"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ProfileEmpty text={t("marketing.profile.competitor.empty")} />
        )}
      </ProfileCard>
    </div>
  );
};
