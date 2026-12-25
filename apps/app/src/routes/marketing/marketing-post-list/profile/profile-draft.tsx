import {
  useStartProfileDraft,
  type MarketingProfileGetResponseDto,
} from "@/hooks/api/marketing-profile";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import {
  Button,
  Container,
  Heading,
  IconButton,
  Text,
  toast,
} from "@medusajs/ui";
import { Spinner } from "@medusajs/icons";
import { IconX } from "@tabler/icons-react";
import { useAtom } from "jotai";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ProfileDraftForm } from "./profile-draft-form";
import { profileDraftSeenAtom } from "./profile-draft-state";

type Props = { profile: MarketingProfileGetResponseDto };

const PARTS = ["messages", "pillars", "competitors"] as const;

/**
 * AI soạn hồ sơ above the content tabs: the start form while the profile is
 * empty, a waiting line while it runs, then what the AI filled in until the
 * shop closes it.
 */
export const ProfileDraft: FC<Props> = ({ profile }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const start = useStartProfileDraft(workspaceSlug);
  const [seen, setSeen] = useAtom(profileDraftSeenAtom);
  const draft = profile.draft;
  const empty =
    !profile.messages.length &&
    !profile.pillars.length &&
    !profile.competitors.length;
  const doneKey = draft?.finishedAt && `${workspaceSlug}:${draft.finishedAt}`;

  // A closed result counts as no draft, so an empty profile gets the form
  // back (after a failed run, or one that found nothing to fill).
  const closed = !!doneKey && seen === doneKey;
  if (!draft || closed) {
    return empty ? (
      <Container className="p-0">
        <ProfileDraftForm />
      </Container>
    ) : null;
  }

  if (draft.status === "RUNNING") {
    return (
      <Container
        data-testid="profile-draft-running"
        className="flex items-center gap-x-3 px-6 py-4"
      >
        <Spinner className="text-ui-fg-interactive animate-spin" />
        <div className="flex flex-col">
          <Text size="small" weight="plus">
            {t("marketing.profile.draft.running")}
          </Text>
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.profile.draft.runningHint")}
          </Text>
        </div>
      </Container>
    );
  }

  const retry = async () => {
    try {
      await start.mutateAsync({
        ...(draft.website && { website: draft.website }),
        competitors: draft.competitors,
      });
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.profile.draft.failed"),
      );
    }
  };
  const filled = draft.filled;
  const total = filled ? PARTS.reduce((sum, p) => sum + filled[p], 0) : 0;

  return (
    <Container data-testid="profile-draft-result" className="px-6 py-4">
      <div className="flex items-start gap-x-3">
        <div className="flex min-w-0 flex-1 flex-col gap-y-1">
          <Heading level="h2">
            {draft.status === "DONE"
              ? t("marketing.profile.draft.done", { count: total })
              : t("marketing.profile.draft.failed")}
          </Heading>
          {draft.status === "DONE" && filled && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {PARTS.flatMap((p) =>
                filled[p] > 0
                  ? [
                      <li key={p}>
                        <Text size="small" className="text-ui-fg-subtle">
                          {t(`marketing.profile.draft.filled.${p}`, {
                            count: filled[p],
                          })}
                        </Text>
                      </li>,
                    ]
                  : [],
              )}
            </ul>
          )}
          {draft.status === "FAILED" && (
            <Button
              size="small"
              variant="secondary"
              className="mt-2 self-start"
              isLoading={start.isPending}
              onClick={retry}
            >
              {t("marketing.profile.draft.retry")}
            </Button>
          )}
        </div>
        <IconButton
          size="small"
          variant="transparent"
          aria-label={t("actions.close")}
          onClick={() => setSeen(doneKey || null)}
        >
          <IconX className="size-4" />
        </IconButton>
      </div>
    </Container>
  );
};
