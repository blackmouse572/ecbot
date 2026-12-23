import {
  isHttpUrl,
  splitOrigins,
} from "@/components/channel-connect/website-origins";
import { KakaoNeedsGuide } from "@/components/channel-connect/kakao-needs-guide";
import { PLATFORM_ICON_SRC } from "@/components/platform-icon/channel-catalog";
import {
  useProvisionApiChannel,
  useProvisionKakao,
  useProvisionWebsiteWidget,
} from "@/hooks/api/accounts";
import { Alert, Button, Heading, Input, Text, toast } from "@medusajs/ui";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import type { Issued } from "@/components/account-connect/issued";
// Kept in a separate module so this file exports only components: a mixed
// module breaks Fast Refresh.
import type { LinkableAccount } from "./linkable-accounts";
import type { ProvisionedPlatform } from "./provisioned-platforms";
import { Form } from "@repo/ui/common-components";

type FormValues = {
  name: string;
  callbackUrl: string;
  allowedOrigins: string;
};

/**
 * Connect step for the eccho-issued channels.
 *
 * Kept out of `ConnectStep` because the direction is reversed: an OAuth channel
 * sends the operator to a third party and brings a `code` back, while these mint
 * a credential here and hand it to the operator. The API channel's signing
 * secret in particular is shown once and is never recoverable, so this step owns
 * the result panel rather than handing off to the wizard's generic success view.
 */
export function ProvisionStep({
  platform,
  onBack,
  onIssued,
}: {
  platform: ProvisionedPlatform;
  onBack: () => void;
  /** Hands the minted credential to the wizard, which advances to the last step. */
  onIssued: (issued: Issued, account: LinkableAccount) => void;
}) {
  const { t } = useTranslation();

  const provisionApiChannel = useProvisionApiChannel();
  const provisionWidget = useProvisionWebsiteWidget();
  const provisionKakao = useProvisionKakao();

  const isApiChannel = platform === "API_CHANNEL";
  const isKakao = platform === "KAKAO_CHANNEL";
  const isPending = isApiChannel
    ? provisionApiChannel.isPending
    : isKakao
      ? provisionKakao.isPending
      : provisionWidget.isPending;

  const form = useForm<FormValues>({
    defaultValues: { name: "", callbackUrl: "", allowedOrigins: "" },
    mode: "onChange",
  });

  const handleSubmit = form.handleSubmit(async (values) => {
    try {
      if (isApiChannel) {
        const res = await provisionApiChannel.mutateAsync({
          name: values.name.trim(),
          callbackUrl: values.callbackUrl.trim(),
        });
        onIssued(
          {
            kind: "API_CHANNEL",
            accountKey: res.accountKey,
            signingSecret: res.signingSecret,
            callbackUrl: res.callbackUrl,
          },
          { id: res.id, type: "API_CHANNEL", name: values.name.trim() },
        );
      } else if (isKakao) {
        const res = await provisionKakao.mutateAsync({
          name: values.name.trim(),
        });
        onIssued(
          { kind: "KAKAO_CHANNEL", skillUrl: res.skillUrl },
          { id: res.id, type: "KAKAO_CHANNEL", name: values.name.trim() },
        );
      } else {
        const res = await provisionWidget.mutateAsync({
          name: values.name.trim(),
          allowedOrigins: splitOrigins(values.allowedOrigins),
        });
        onIssued(
          { kind: "WEBSITE_WIDGET", widgetKey: res.widgetKey },
          { id: res.id, type: "WEBSITE_WIDGET", name: values.name.trim() },
        );
      }
    } catch (error) {
      const message =
        (error as { body?: { message?: string }; message?: string })?.body
          ?.message ??
        (error as { message?: string })?.message ??
        "";
      toast.error(t("accounts.link.error", { error: message }));
    }
  });

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-y-8">
      {isKakao ? (
        // Laid out like the Telegram connect step: a platform the owner sets
        // up elsewhere, so its logo leads.
        <div className="flex items-center gap-x-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-ui-border-base bg-ui-bg-subtle">
            <img
              src={PLATFORM_ICON_SRC.kakaotalk}
              alt="KakaoTalk"
              className="size-8"
            />
          </div>
          <div>
            <Heading>
              {t("accounts.create.connect.title", { platform: "KakaoTalk" })}
            </Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t("accounts.kakao.description")}
            </Text>
          </div>
        </div>
      ) : (
        <div>
          <Heading>
            {t(
              isApiChannel
                ? "accounts.create.provision.apiChannel.title"
                : "accounts.create.provision.websiteWidget.title",
            )}
          </Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t(
              isApiChannel
                ? "accounts.create.provision.apiChannel.description"
                : "accounts.create.provision.websiteWidget.description",
            )}
          </Text>
        </div>
      )}

      <Form {...form}>
        <div className="flex w-full flex-col gap-y-4">
          {isKakao && (
            <Alert variant="warning">{t("accounts.kakao.notice")}</Alert>
          )}
          <Form.Field
            name="name"
            control={form.control}
            rules={{ required: t("accounts.create.provision.nameLabel") }}
            render={({ field }) => (
              <Form.Item>
                <Form.Label>
                  {t("accounts.create.provision.nameLabel")}
                </Form.Label>
                <Form.Control>
                  <Input
                    placeholder={t(
                      isApiChannel
                        ? "accounts.create.provision.apiChannel.namePlaceholder"
                        : isKakao
                          ? "accounts.kakao.namePlaceholder"
                          : "accounts.create.provision.websiteWidget.namePlaceholder",
                    )}
                    {...field}
                  />
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />

          {isKakao ? (
            <KakaoNeedsGuide />
          ) : isApiChannel ? (
            <Form.Field
              name="callbackUrl"
              control={form.control}
              rules={{
                required: t(
                  "accounts.create.provision.apiChannel.callbackLabel",
                ),
                pattern: {
                  // HTTPS only — the callback carries conversation content and
                  // the signature is worthless over a readable channel.
                  value: /^https:\/\/.+/i,
                  message: t(
                    "accounts.create.provision.apiChannel.callbackInvalid",
                  ),
                },
              }}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>
                    {t("accounts.create.provision.apiChannel.callbackLabel")}
                  </Form.Label>
                  <Form.Control>
                    <Input
                      placeholder="https://your-app.example.com/ecbot/replies"
                      autoComplete="off"
                      {...field}
                    />
                  </Form.Control>
                  <Text size="xsmall" className="text-ui-fg-subtle">
                    {t("accounts.create.provision.apiChannel.callbackHint")}
                  </Text>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          ) : (
            <Form.Field
              name="allowedOrigins"
              control={form.control}
              rules={{
                required: t(
                  "accounts.create.provision.websiteWidget.originsLabel",
                ),
                validate: (value: string) =>
                  splitOrigins(value).every(isHttpUrl) ||
                  t("accounts.create.provision.websiteWidget.originsInvalid"),
              }}
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>
                    {t("accounts.create.provision.websiteWidget.originsLabel")}
                  </Form.Label>
                  <Form.Control>
                    <Input
                      placeholder="https://shop.example.com, https://www.example.com"
                      autoComplete="off"
                      {...field}
                    />
                  </Form.Control>
                  <Text size="xsmall" className="text-ui-fg-subtle">
                    {t("accounts.create.provision.websiteWidget.originsHint")}
                  </Text>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />
          )}

          <div className="flex gap-x-2">
            <Button type="button" variant="secondary" onClick={onBack}>
              {t("actions.back")}
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={!form.formState.isValid}
              isLoading={isPending}
            >
              {t("accounts.create.provision.cta")}
            </Button>
          </div>
        </div>
      </Form>
    </div>
  );
}
