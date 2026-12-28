import { useSearchParams } from "react-router-dom";
import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useAccounts } from "@/hooks/api/accounts";
import {
  useCreateMarketingPost,
  useMarketingPostVariants,
  useUpdateMarketingPost,
  type MarketingPostGetResponseDto,
  type MarketingPostPlatform,
} from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Sparkles, Spinner } from "@medusajs/icons";
import { Button, clx, Heading, Text, toast } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { useMemo, useRef, type FC } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  MARKETING_POST_PLATFORM,
  MARKETING_POST_PLATFORM_LABEL,
} from "../../constants";
import {
  marketingPostFormSchema,
  type MarketingPostFormData,
} from "../../schemas";
import { PostAccountPicker } from "./post-account-picker";
import { PostEditor } from "./post-editor";
import { PostImages } from "./post-images";
import { PostPreview } from "./post-preview";
import { PostTimePicker } from "./post-time-picker";
import {
  fromPost,
  isPostAccount,
  postPlatforms,
  postProblems,
  roomLeft,
  toLocalInput,
  toPostBody,
} from "./utils";

type PostComposeFormProps = {
  /** Sửa: the post to change. Left out: a new post. */
  post?: MarketingPostGetResponseDto;
};

/** ?at= from an empty calendar slot, kept only while it is still ahead. */
const slotTime = (value: string | null) => {
  const at = value ? new Date(value) : null;
  return at && at.getTime() > Date.now() ? at : null;
};

const EMPTY: MarketingPostFormData = {
  text: "",
  imageUrls: [],
  variants: {},
  accountIds: [],
  when: "now",
  publishAt: "",
};

/** Soạn bài: write once, pick the accounts, see each channel's version. */
export const PostComposeForm: FC<PostComposeFormProps> = ({ post }) => {
  const { t, i18n } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const photos = useRef<{ open: () => void }>(null);
  const { handleSuccess } = useRouteModal();
  const create = useCreateMarketingPost(workspaceSlug);
  const update = useUpdateMarketingPost(workspaceSlug);
  const write = useMarketingPostVariants(workspaceSlug);
  const { accounts: all } = useAccounts({ perPage: 100 } as never);

  const accounts = useMemo(
    () =>
      (all ?? []).filter(
        (account) => isPostAccount(account.type) && account.status === "ACTIVE",
      ),
    [all],
  );

  // A new post from an empty calendar slot starts Hẹn giờ at that time.
  const [searchParams] = useSearchParams();
  const publishAt = post ? null : slotTime(searchParams.get("at"));

  const form = useForm<MarketingPostFormData>({
    resolver: zodResolver(marketingPostFormSchema),
    defaultValues: post
      ? fromPost(post)
      : publishAt
        ? { ...EMPTY, when: "later", publishAt: toLocalInput(publishAt) }
        : EMPTY,
  });
  const values = useWatch({ control: form.control }) as MarketingPostFormData;
  const platforms = postPlatforms(accounts, values.accountIds);
  const problems = postProblems(values, platforms);
  // Accounts whose channel needs a photo the post does not have yet.
  const needsPhoto = problems
    .filter((problem) => problem.kind === "image")
    .map((problem) => problem.platform);
  const photoless = accounts
    .filter(
      (account) =>
        values.accountIds.includes(account.id) &&
        isPostAccount(account.type) &&
        needsPhoto.includes(MARKETING_POST_PLATFORM[account.type]),
    )
    .map((account) => account.id);

  const chosen = accounts.filter((account) =>
    values.accountIds.includes(account.id),
  );
  const accountNames: Partial<Record<MarketingPostPlatform, string>> = {};
  const counts: Partial<Record<MarketingPostPlatform, number>> = {};
  chosen.forEach((account) => {
    if (!isPostAccount(account.type)) return;
    const platform = MARKETING_POST_PLATFORM[account.type];
    accountNames[platform] ??= account.name;
    counts[platform] = (counts[platform] ?? 0) + 1;
  });

  const save = async (data: MarketingPostFormData, draft: boolean) => {
    const body = toPostBody(data, platforms, draft);
    try {
      if (post) await update.mutateAsync({ post: post.id, body });
      else await create.mutateAsync(body);
      toast.success(
        t(
          draft
            ? "marketing.compose.saved.draft"
            : data.when === "later"
              ? "marketing.compose.saved.scheduled"
              : "marketing.compose.saved.now",
        ),
      );
      handleSuccess();
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.compose.saved.failed"),
      );
    }
  };

  const handleSubmit = form.handleSubmit(async (data) => {
    if (!data.accountIds.length) {
      form.setError("accountIds", {
        message: t("marketing.compose.errors.accounts"),
      });
      return;
    }
    if (data.when === "later" && !data.publishAt) {
      form.setError("publishAt", {
        message: t("marketing.compose.errors.publishAt"),
      });
      return;
    }
    if (problems.length) {
      toast.error(t("marketing.compose.errors.problems"));
      return;
    }
    await save(data, false);
  });

  const handleDraft = form.handleSubmit((data) => save(data, true));

  const writeAll = async () => {
    try {
      const written = await write.mutateAsync({
        text: values.text,
        platforms,
      });
      form.setValue("variants", { ...values.variants, ...written });
      toast.success(t("marketing.compose.ai.done"));
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.compose.ai.failed"),
      );
    }
  };

  const setVariant = (platform: MarketingPostPlatform, text: string | null) => {
    const next = { ...form.getValues("variants") };
    if (text === null) delete next[platform];
    else next[platform] = text;
    form.setValue("variants", next);
  };

  const pending = create.isPending || update.isPending;
  const total = values.accountIds.length;
  const room = roomLeft(platforms, values.text, values.variants);
  const number = (value: number) => value.toLocaleString(i18n.language);
  const time =
    values.when === "later" && values.publishAt
      ? getShortDate(new Date(values.publishAt))
      : t("marketing.compose.preview.justNow");

  return (
    <RouteFocusModal.Form form={form}>
      <KeyboundForm onSubmit={handleSubmit} className="flex h-full flex-col">
        <RouteFocusModal.Header />
        <RouteFocusModal.Body className="flex flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <div className="flex flex-1 justify-center lg:overflow-y-auto">
            <div className="flex w-full max-w-[660px] flex-col gap-y-7 px-6 py-10">
              <div className="flex flex-col gap-y-1">
                <RouteFocusModal.Title asChild>
                  <Heading level="h1" className="animate-text-rise">
                    {t(
                      post
                        ? "marketing.compose.editTitle"
                        : "marketing.compose.title",
                    )}
                  </Heading>
                </RouteFocusModal.Title>
                <Text
                  size="small"
                  className="text-ui-fg-subtle animate-text-rise-late"
                >
                  {t("marketing.compose.description")}
                </Text>
              </div>

              <Form.Field
                control={form.control}
                name="accountIds"
                render={({ field: { value, onChange } }) => (
                  <Form.Item>
                    <div className="flex items-center justify-between">
                      <Form.Label>{t("marketing.compose.accounts")}</Form.Label>
                      {accounts.length > 0 && (
                        <Text size="xsmall" className="text-ui-fg-subtle">
                          {t("marketing.compose.picked", {
                            count: value.length,
                            total: accounts.length,
                          })}
                        </Text>
                      )}
                    </div>
                    {accounts.length ? (
                      <PostAccountPicker
                        accounts={accounts}
                        value={value}
                        onChange={(next) => {
                          form.clearErrors("accountIds");
                          onChange(next);
                        }}
                        label={t("marketing.compose.accounts")}
                        invalid={photoless}
                      />
                    ) : (
                      <Text size="small" className="text-ui-fg-subtle">
                        {t("marketing.compose.noAccounts")}
                      </Text>
                    )}
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />

              <Form.Field
                control={form.control}
                name="text"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>{t("marketing.compose.text")}</Form.Label>
                    <PostEditor
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      label={t("marketing.compose.text")}
                      placeholder={t("marketing.compose.textPlaceholder")}
                      onAddPhoto={() => photos.current?.open()}
                      status={
                        room && (
                          <Text
                            size="xsmall"
                            className={clx(
                              "whitespace-nowrap px-1 tabular-nums transition-colors",
                              room.left < 0
                                ? "text-ui-fg-error"
                                : room.left < room.max * 0.1
                                  ? "text-ui-tag-orange-text"
                                  : "text-ui-fg-muted",
                            )}
                          >
                            {t(
                              room.left < 0
                                ? "marketing.compose.over"
                                : "marketing.compose.left",
                              {
                                channel:
                                  MARKETING_POST_PLATFORM_LABEL[room.platform],
                                count: number(Math.abs(room.left)),
                              },
                            )}
                          </Text>
                        )
                      }
                      actions={
                        <Button
                          size="small"
                          variant="secondary"
                          type="button"
                          disabled={
                            write.isPending ||
                            !values.text.trim() ||
                            !platforms.length
                          }
                          onClick={() => void writeAll()}
                        >
                          {write.isPending ? (
                            <>
                              <Spinner className="text-ui-tag-purple-icon animate-spin" />
                              <span className="shimmer">
                                {t("marketing.compose.ai.writing", {
                                  count: platforms.length,
                                })}
                              </span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="text-ui-tag-purple-icon" />
                              {t("marketing.compose.ai.writeAll")}
                            </>
                          )}
                        </Button>
                      }
                    >
                      <Form.Field
                        control={form.control}
                        name="imageUrls"
                        render={({ field: { value, onChange } }) => (
                          <PostImages
                            ref={photos}
                            value={value}
                            onChange={onChange}
                          />
                        )}
                      />
                    </PostEditor>
                    {needsPhoto.map((platform) => (
                      <Text
                        key={platform}
                        size="small"
                        className="text-ui-fg-error"
                      >
                        {t("marketing.compose.problems.image", {
                          channel: MARKETING_POST_PLATFORM_LABEL[platform],
                        })}
                      </Text>
                    ))}
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />

              <Form.Field
                control={form.control}
                name="publishAt"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>{t("marketing.compose.when.label")}</Form.Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="radiogroup"
                        aria-label={t("marketing.compose.when.label")}
                        className="bg-ui-bg-component flex rounded-md p-0.5"
                      >
                        {(["now", "later"] as const).map((when) => (
                          <button
                            key={when}
                            type="button"
                            role="radio"
                            aria-checked={values.when === when}
                            onClick={() => form.setValue("when", when)}
                            className={clx(
                              "txt-compact-small-plus focus-visible:shadow-borders-focus rounded-[4px] px-3 py-1 outline-none transition-colors",
                              values.when === when
                                ? "bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest"
                                : "text-ui-fg-subtle hover:text-ui-fg-base",
                            )}
                          >
                            {t(`marketing.compose.when.${when}`)}
                          </button>
                        ))}
                      </div>
                      {values.when === "later" && (
                        <Form.Control>
                          <PostTimePicker
                            className="w-64"
                            value={field.value}
                            onChange={(next) => {
                              form.clearErrors("publishAt");
                              field.onChange(next);
                            }}
                          />
                        </Form.Control>
                      )}
                    </div>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
            </div>
          </div>

          <div className="bg-ui-bg-subtle border-ui-border-base shrink-0 border-t px-6 py-8 lg:w-[480px] lg:overflow-y-auto lg:border-t-0 lg:border-l lg:px-9 xl:w-[520px]">
            <PostPreview
              platforms={platforms}
              accountNames={accountNames}
              counts={counts}
              text={values.text}
              imageUrls={values.imageUrls}
              variants={values.variants}
              problems={problems}
              time={time}
              writing={write.isPending}
              onVariant={setVariant}
            />
          </div>
        </RouteFocusModal.Body>
        <RouteFocusModal.Footer>
          <div className="flex w-full items-center gap-x-2">
            <RouteFocusModal.Close asChild>
              <Button size="small" variant="secondary" type="button">
                {t("actions.cancel")}
              </Button>
            </RouteFocusModal.Close>
            <div className="flex-1" />
            <Button
              size="small"
              variant="secondary"
              type="button"
              disabled={pending}
              onClick={() => void handleDraft()}
            >
              {t("marketing.compose.saveDraft")}
            </Button>
            <Button size="small" type="submit" isLoading={pending}>
              {values.when === "later"
                ? t("marketing.compose.schedule", { count: total })
                : t("marketing.compose.publish", { count: total })}
            </Button>
          </div>
        </RouteFocusModal.Footer>
      </KeyboundForm>
    </RouteFocusModal.Form>
  );
};
