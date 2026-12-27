import {
  type AiProviderCreateRequestDto,
  type AiProviderKind,
  type AiProviderResponseDto,
  useCreateAiProvider,
  useUpdateAiProvider,
} from "@/hooks/api/ai-providers";
import { readApiError } from "@/libs/api-error";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Input, Text } from "@medusajs/ui";
import { Form, PasswordInput } from "@repo/ui/common-components";
import { type FC, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  AI_PROVIDER_KEY_URLS,
  AI_PROVIDER_KINDS,
  API_ERROR_KEY_REJECTED,
  API_ERROR_UNREACHABLE,
} from "../../constants";
import { aiProviderSchema, type TAiProviderSchema } from "../../schemas";

const SCHEMA_ERRORS = [
  "nameRequired",
  "apiKeyRequired",
  "accountIdRequired",
  "regionRequired",
  "url",
  "tooLong",
];

type Props = {
  kind: AiProviderKind;
  /** Set when changing the key of a saved provider. */
  provider?: AiProviderResponseDto;
  onBack: () => void;
  onDone: () => void;
};

/**
 * Step 2 of adding a provider: the fields its kind needs. Lưu tests the key
 * with the provider and saves it; a refusal stays in the form to fix.
 */
export const AiProviderForm: FC<Props> = ({
  kind,
  provider,
  onBack,
  onDone,
}) => {
  const { t } = useTranslation(undefined, { keyPrefix: "app.setup.ai.form" });
  const create = useCreateAiProvider();
  const update = useUpdateAiProvider();
  const [failure, setFailure] = useState<string>();
  const fields: readonly string[] =
    AI_PROVIDER_KINDS.find((item) => item.kind === kind)?.fields ?? [];
  const keyUrl = AI_PROVIDER_KEY_URLS[kind];
  const compatible = kind === "OPENAI_COMPATIBLE";

  const form = useForm<TAiProviderSchema>({
    resolver: zodResolver(aiProviderSchema),
    defaultValues: {
      kind,
      editing: !!provider,
      name: provider?.name ?? "",
      apiKey: "",
      baseUrl: provider?.baseUrl ?? "",
      accountId: provider?.accountId ?? "",
      region: provider?.region ?? "",
    },
  });

  // Schema codes are translated here; API messages arrive translated.
  const error = (message?: string) =>
    message && SCHEMA_ERRORS.includes(message)
      ? t(`errors.${message}`)
      : message;

  const onSubmit = form.handleSubmit(async ({ editing: _, ...values }) => {
    setFailure(undefined);
    // Only what this kind uses, and never an empty string.
    const body = Object.fromEntries(
      Object.entries(values).filter(
        ([key, value]) =>
          value && (key === "kind" || key === "apiKey" || fields.includes(key)),
      ),
    ) as AiProviderCreateRequestDto;
    try {
      if (provider?.id) {
        const { kind: _kind, ...changes } = body;
        await update.mutateAsync({ id: provider.id, body: changes });
      } else {
        await create.mutateAsync(body);
      }
      onDone();
    } catch (cause) {
      const { code, message, fields: invalid } = readApiError(cause);
      const text = message ?? t("errors.failed");
      // A refused key or an address that does not answer belongs under the
      // field that caused it; anything else shows above the buttons.
      const field =
        code === API_ERROR_KEY_REJECTED
          ? "apiKey"
          : code === API_ERROR_UNREACHABLE && compatible
            ? "baseUrl"
            : undefined;
      for (const [name, error] of Object.entries(invalid)) {
        form.setError(name as keyof TAiProviderSchema, { message: error });
      }
      if (field) form.setError(field, { message: text });
      else if (!Object.keys(invalid).length) setFailure(text);
    }
  });

  const text = (
    name: "name" | "baseUrl" | "accountId" | "region",
    mono = false,
  ) => (
    <Form.Field
      key={name}
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Form.Item>
          <Form.Label>{t(`fields.${name}`)}</Form.Label>
          <Form.Control>
            <Input
              {...field}
              className={mono ? "font-mono" : undefined}
              placeholder={t(`placeholders.${name}`)}
              autoComplete="off"
            />
          </Form.Control>
          <Form.ErrorMessage>
            {error(fieldState.error?.message)}
          </Form.ErrorMessage>
        </Form.Item>
      )}
    />
  );

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-col">
        <div className="flex flex-col gap-y-4 overflow-y-auto px-5 py-5">
          {compatible && text("name")}
          {compatible && text("baseUrl", true)}
          <Form.Field
            control={form.control}
            name="apiKey"
            render={({ field, fieldState }) => (
              <Form.Item>
                <Form.Label optional={compatible || !!provider}>
                  {t("fields.apiKey")}
                </Form.Label>
                <Form.Control>
                  <PasswordInput
                    {...field}
                    autoFocus={!compatible}
                    autoComplete="off"
                    className="font-mono"
                    placeholder={
                      provider?.keyLast4
                        ? t("placeholders.savedKey", {
                            last4: provider.keyLast4,
                          })
                        : undefined
                    }
                    errorMessage={error(fieldState.error?.message)}
                  />
                </Form.Control>
                {keyUrl && (
                  <Form.Hint>
                    <a
                      href={keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover"
                    >
                      {t("getKey")}
                    </a>
                  </Form.Hint>
                )}
              </Form.Item>
            )}
          />
          {fields.includes("accountId") && text("accountId", true)}
          {fields.includes("region") && text("region", true)}
          {failure && (
            <Text
              role="alert"
              size="small"
              className="text-ui-fg-error animate-reveal"
            >
              {failure}
            </Text>
          )}
        </div>
        <div className="border-ui-border-base flex justify-end gap-x-2 border-t px-5 py-3">
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={onBack}
          >
            {t(provider ? "cancel" : "back")}
          </Button>
          <Button
            type="submit"
            size="small"
            variant="primary"
            isLoading={create.isPending || update.isPending}
          >
            {t("save")}
          </Button>
        </div>
      </form>
    </Form>
  );
};
