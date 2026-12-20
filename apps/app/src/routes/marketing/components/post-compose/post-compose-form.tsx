import { useSearchParams } from "react-router-dom";
import { RouteFocusModal, useRouteModal } from "@/components/modals";
import { PlainTextEditor } from "@/components/common/plain-text-editor";
import { KeyboundForm } from "@/components/utils/keybound-form";
import { useAccounts } from "@/hooks/api/accounts";
import {
  useCreateMarketingPost,
  useMarketingPostVariants,
  useUpdateMarketingPost,
  type MarketingPostGetResponseDto,
  type MarketingPostPlatform,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Sparkles } from "@medusajs/icons";
import { I18nProvider } from "@/providers/i18n/i18n-provider";
import {
  Button,
  clx,
  DatePicker,
  Heading,
  Input,
  Text,
  toast,
} from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import { useMemo, type FC } from "react";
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
import { PostImages } from "./post-images";
import { PostPreview } from "./post-preview";
import {
  fromPost,
  isPostAccount,
  postPlatforms,
  postProblems,
  toLocalInput,
  toPostBody,
  withPostDay,
  withPostTime,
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
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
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

  return (
    <RouteFocusModal.Form form={form}>
      <KeyboundForm onSubmit={handleSubmit} className="flex h-full flex-col">
        <RouteFocusModal.Header />
        <RouteFocusModal.Body className="flex flex-1 flex-col items-center overflow-y-auto">
          <div className="grid w-full max-w-[1120px] gap-x-10 gap-y-8 px-6 py-10 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="flex flex-col gap-y-6">
              <div className="flex flex-col gap-y-1">
                <RouteFocusModal.Title asChild>
                  <Heading level="h1">
                    {t(
                      post
                        ? "marketing.compose.editTitle"
                        : "marketing.compose.title",
                    )}
                  </Heading>
                </RouteFocusModal.Title>
                <Text size="small" className="text-ui-fg-subtle">
                  {t("marketing.compose.description")}
                </Text>
              </div>

              <Form.Field
                control={form.control}
                name="text"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>{t("marketing.compose.text")}</Form.Label>
                    <PlainTextEditor
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      label={t("marketing.compose.text")}
                      className="[&_.ProseMirror]:min-h-48"
                      placeholder={t("marketing.compose.textPlaceholder")}
                      actions={
                        <Button
                          size="small"
                          variant="transparent"
                          type="button"
                          isLoading={write.isPending}
                          disabled={!values.text.trim() || !platforms.length}
                          onClick={() => void writeAll()}
                        >
                          <Sparkles />
                          {t("marketing.compose.ai.writeAll")}
                        </Button>
                      }
                    />
                    <Form.Hint>{t("marketing.compose.textHint")}</Form.Hint>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />

              <Form.Field
                control={form.control}
                name="imageUrls"
                render={({ field: { value, onChange } }) => (
                  <Form.Item>
                    <Form.Label optional={!needsPhoto.length}>
                      {t("marketing.compose.images.label")}
                    </Form.Label>
                    <PostImages value={value} onChange={onChange} />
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
                  </Form.Item>
                )}
              />

              <Form.Field
                control={form.control}
                name="accountIds"
                render={({ field: { value, onChange } }) => (
                  <Form.Item>
                    <Form.Label>{t("marketing.compose.accounts")}</Form.Label>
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
                        // The picker writes the date the way the UI language
                        // does; the time sits in its own field.
                        <div className="grid w-72 grid-cols-[1fr_6.5rem] gap-x-2">
                          <I18nProvider>
                            <Form.Control>
                              <DatePicker
                                aria-label={t("marketing.compose.when.at")}
                                minValue={new Date()}
                                value={
                                  field.value ? new Date(field.value) : null
                                }
                                onChange={(day) => {
                                  if (!day) return;
                                  form.clearErrors("publishAt");
                                  field.onChange(withPostDay(field.value, day));
                                }}
                              />
                            </Form.Control>
                          </I18nProvider>
                          <Input
                            type="time"
                            aria-label={t("marketing.compose.when.time")}
                            className="tabular-nums"
                            disabled={!field.value}
                            value={field.value.slice(11, 16)}
                            onChange={(event) =>
                              event.target.value &&
                              field.onChange(
                                withPostTime(field.value, event.target.value),
                              )
                            }
                          />
                        </div>
                      )}
                    </div>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
            </div>

            <div className="flex flex-col gap-y-3 lg:sticky lg:top-10 lg:self-start">
              <Text
                size="small"
                weight="plus"
                className="flex h-7 items-center"
              >
                {t("marketing.compose.preview.title")}
              </Text>
              <PostPreview
                platforms={platforms}
                accountNames={accountNames}
                counts={counts}
                text={values.text}
                imageUrls={values.imageUrls}
                variants={values.variants}
                problems={problems}
                onVariant={setVariant}
              />
            </div>
          </div>
        </RouteFocusModal.Body>
        <RouteFocusModal.Footer>
          <div className="flex items-center justify-end gap-x-2">
            <RouteFocusModal.Close asChild>
              <Button size="small" variant="secondary" type="button">
                {t("actions.cancel")}
              </Button>
            </RouteFocusModal.Close>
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
