import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import {
  useConfirmMerge,
  useCustomerMergeSuggestion,
  useDismissMerge,
  useUnmergeCustomer,
  type CustomerMergeSuggestionGetResponseDto,
} from "@/hooks/api/customer-merge-suggestions";
import { readApiError } from "@/libs/api-error";
import { languageName } from "@/libs/language-name";
import { Button, Heading, Text, toast } from "@medusajs/ui";
import { FormSkeleton } from "@repo/ui/common-components";
import { IconArrowsLeftRight } from "@tabler/icons-react";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useParams } from "react-router-dom";
import type { ChoiceField, MergeSide } from "../types";
import {
  buildConfirmRequest,
  customerOfSide,
  differingFields,
  notesOf,
  sideWithValue,
  survivorSideOf,
} from "../utils";
import { FieldChoice } from "./components/field-choice";
import { MergeFacts } from "./components/merge-facts";
import { ProfileCard } from "./components/profile-card";

const SHOWN_FIELDS = ["phone", "email", "language", "profileSummary"] as const;

/**
 * Xem và gộp. Opened from the customer panel it carries location state `from`
 * and goes back there.
 */
export const MergeReview = () => {
  const { suggestionId } = useParams();
  const { state } = useLocation();
  const from: unknown = state?.from;
  const prev = typeof from === "string" && from.startsWith("/") ? from : "..";

  return (
    <RouteFocusModal prev={prev}>
      <MergeReviewContent id={suggestionId} />
    </RouteFocusModal>
  );
};

const MergeReviewContent: FC<{ id?: string }> = ({ id }) => {
  const { t } = useTranslation();
  const { suggestion, isPending, isError } = useCustomerMergeSuggestion(id);

  return (
    <div className="flex h-full flex-col">
      <RouteFocusModal.Header>
        <RouteFocusModal.Title asChild>
          <span className="sr-only">
            {t("customers.suggestions.review.title")}
          </span>
        </RouteFocusModal.Title>
        <RouteFocusModal.Description className="sr-only">
          {t("customers.suggestions.description")}
        </RouteFocusModal.Description>
      </RouteFocusModal.Header>
      {suggestion ? (
        <MergeReviewForm suggestion={suggestion} />
      ) : (
        <RouteFocusModal.Body className="flex flex-1 justify-center overflow-y-auto px-6 py-10">
          <div className="w-full max-w-[720px]">
            {isError ? (
              <Text className="text-ui-fg-error">
                {t("customers.suggestions.loadFailed")}
              </Text>
            ) : (
              isPending && (
                <FormSkeleton label={t("general.loading")} fieldCount={5} />
              )
            )}
          </div>
        </RouteFocusModal.Body>
      )}
    </div>
  );
};

const MergeReviewForm: FC<{
  suggestion: CustomerMergeSuggestionGetResponseDto;
}> = ({ suggestion }) => {
  const { t, i18n } = useTranslation();
  const { handleSuccess } = useRouteModal();
  const survivorSide = survivorSideOf(suggestion);
  const survivor = customerOfSide(suggestion, survivorSide);
  const differing = differingFields(suggestion);
  const [picks, setPicks] = useState<Partial<Record<ChoiceField, MergeSide>>>(
    () => Object.fromEntries(differing.map((field) => [field, survivorSide])),
  );

  const confirm = useConfirmMerge(suggestion.id);
  const dismiss = useDismissMerge();
  const unmerge = useUnmergeCustomer(survivor.id);
  const isPendingPair = suggestion.status === "PENDING";

  const nameSide =
    picks.name ?? sideWithValue(suggestion, "name", survivorSide);
  const mergedName =
    (nameSide && customerOfSide(suggestion, nameSide).name?.trim()) ||
    t("customers.list.unnamed");

  // The channel tells the two profiles apart; when both came in on the same
  // channel, their names do.
  const channelLabel = (side: MergeSide) => {
    const channel = customerOfSide(suggestion, side).channels?.[0];

    // SAFETY: the API fills `channels` with account types.
    return channel ? channelOf(channel as AccountType).label : null;
  };
  const sameChannel = channelLabel("A") === channelLabel("B");
  const sourceOf = (side: MergeSide) =>
    (!sameChannel && channelLabel(side)) ||
    customerOfSide(suggestion, side).name?.trim() ||
    t("customers.list.unnamed");

  const shown = (field: ChoiceField, side: MergeSide) => {
    const value = customerOfSide(suggestion, side)[field] ?? "";

    return field === "language" ? languageName(value, i18n.language) : value;
  };

  const handleMerge = async () => {
    try {
      await confirm.mutateAsync(buildConfirmRequest(suggestion, picks));
      toast.success(
        t("customers.suggestions.toast.merged", { name: mergedName }),
        {
          action: {
            label: t("customers.suggestions.actions.undo"),
            altText: t("customers.suggestions.actions.undo"),
            onClick: () => {
              void unmerge.mutateAsync().then(
                () =>
                  toast.success(
                    t("conversations.customer.panel.unmerge.toast.success"),
                  ),
                () =>
                  toast.error(
                    t("conversations.customer.panel.unmerge.toast.failed"),
                  ),
              );
            },
          },
        },
      );
      handleSuccess();
    } catch (error) {
      toast.error(
        readApiError(error).message ??
          t("customers.suggestions.toast.mergeFailed"),
      );
    }
  };

  const handleDismiss = async () => {
    try {
      await dismiss.mutateAsync(suggestion.id);
      toast.success(t("customers.suggestions.toast.dismissed"));
      handleSuccess();
    } catch {
      toast.error(t("customers.suggestions.toast.dismissFailed"));
    }
  };

  const notes = notesOf(suggestion);

  return (
    <>
      <RouteFocusModal.Body className="flex flex-1 justify-center overflow-y-auto px-6 py-10">
        <div className="flex w-full max-w-[720px] flex-col gap-y-8">
          <div className="flex flex-col gap-y-1">
            <Heading>{t("customers.suggestions.review.title")}</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t(
                `customers.suggestions.review.match.${suggestion.matchField}`,
                {
                  value: suggestion.matchValue,
                },
              )}
            </Text>
            {!isPendingPair && (
              <Text size="small" className="text-ui-fg-muted">
                {t(
                  `customers.suggestions.review.resolved.${suggestion.status}`,
                )}
              </Text>
            )}
          </div>

          <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ProfileCard customer={suggestion.customerA} />
            <ProfileCard customer={suggestion.customerB} />
            <span
              aria-hidden
              className="bg-ui-bg-base shadow-borders-base text-ui-fg-muted absolute left-1/2 top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 rotate-90 items-center justify-center rounded-full sm:rotate-0 [&_svg]:size-4"
            >
              <IconArrowsLeftRight />
            </span>
          </div>

          <section className="flex flex-col gap-y-3">
            <div className="flex items-baseline justify-between gap-x-4">
              <Heading level="h3">
                {t("customers.suggestions.review.choose")}
              </Heading>
              <Text size="small" className="text-ui-fg-muted">
                {differing.length
                  ? t("customers.suggestions.review.differingCount", {
                      count: differing.length,
                    })
                  : t("customers.suggestions.review.noneDiffering")}
              </Text>
            </div>
            {differing.map((field) => (
              <FieldChoice
                key={field}
                label={t(`customers.suggestions.fields.${field}`)}
                value={picks[field] ?? survivorSide}
                onChange={(side) =>
                  setPicks((prev) => ({ ...prev, [field]: side }))
                }
                options={(["A", "B"] as const).map((side) => ({
                  side,
                  value: shown(field, side),
                  source: sourceOf(side),
                }))}
              />
            ))}

            <dl className="border-ui-border-base grid grid-cols-1 gap-x-2 gap-y-2 border-t border-dashed pt-4 sm:grid-cols-[160px_minmax(0,1fr)]">
              {SHOWN_FIELDS.map((field) => {
                const side = sideWithValue(suggestion, field, survivorSide);

                // Asked above, or empty on both sides.
                if (differing.includes(field) || !side) return null;

                const other = customerOfSide(
                  suggestion,
                  side === "A" ? "B" : "A",
                )[field]?.trim();

                return (
                  <KeptRow
                    key={field}
                    label={t(`customers.suggestions.fields.${field}`)}
                    values={[
                      {
                        value: shown(field, side),
                        // Only one profile had it: say which.
                        source: other ? undefined : sourceOf(side),
                      },
                    ]}
                  />
                );
              })}
              {notes.length > 0 && (
                <KeptRow
                  label={t("customers.suggestions.fields.notes")}
                  values={notes.map((note) => ({
                    value: note.value,
                    source: sourceOf(note.side),
                  }))}
                />
              )}
            </dl>
          </section>

          <MergeFacts suggestion={suggestion} name={mergedName} />
        </div>
      </RouteFocusModal.Body>
      <RouteFocusModal.Footer>
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {isPendingPair ? (
            <Button
              size="small"
              variant="transparent"
              type="button"
              onClick={handleDismiss}
              isLoading={dismiss.isPending}
            >
              {t("customers.suggestions.actions.dismissSuggestion")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2">
            {isPendingPair && (
              <Text size="small" className="text-ui-fg-muted hidden md:block">
                {t("customers.suggestions.review.undoHint")}
              </Text>
            )}
            <RouteFocusModal.Close asChild>
              <Button size="small" variant="secondary" type="button">
                {t("actions.cancel")}
              </Button>
            </RouteFocusModal.Close>
            {isPendingPair && (
              <Button
                size="small"
                type="button"
                onClick={handleMerge}
                isLoading={confirm.isPending}
              >
                {t("customers.suggestions.actions.mergeInto", {
                  name: mergedName,
                })}
              </Button>
            )}
          </div>
        </div>
      </RouteFocusModal.Footer>
    </>
  );
};

const KeptRow: FC<{
  label: string;
  values: { value: string; source?: string }[];
}> = ({ label, values }) => (
  <>
    <dt>
      <Text size="small" weight="plus" className="text-ui-fg-subtle">
        {label}
      </Text>
    </dt>
    <dd className="flex min-w-0 flex-col gap-y-1">
      {values.map(({ value, source }) => (
        <Text key={value} size="small" className="break-words">
          {value}
          {source && <span className="text-ui-fg-muted"> ({source})</span>}
        </Text>
      ))}
    </dd>
  </>
);
