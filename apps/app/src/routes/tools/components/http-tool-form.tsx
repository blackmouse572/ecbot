import { NoteTextarea } from "@/components/common/note-textarea";
import { Badge, Button, Input, Select, clx } from "@medusajs/ui";
import { Form } from "@repo/ui/common-components";
import {
  useImperativeHandle,
  useState,
  type FC,
  type ReactNode,
  type Ref,
} from "react";
import type { ToolTestResult } from "@/hooks/api/tools";
import { useForm, type FieldPath } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { HeadersEditor, type HeadersEditorMode } from "./headers-editor";
import { HttpRequestPreview } from "./http-request-preview";
import { PathVariablesFields } from "./path-variables-fields";
import { HttpToolTestStep } from "./http-tool-test-step";
import { buildTestArgs, missingPathVariables } from "./test-args";
import { rowsToSchemaPayload } from "./http-tool-payload";
import {
  JsonSchemaEditor,
  type JsonSchemaEditorMode,
  type SchemaProp,
} from "./json-schema-editor";
import {
  AUTH_PLACEMENTS,
  AUTH_TYPES,
  createHttpToolSchema,
  HTTP_METHODS,
  httpToolTestSchema,
  type HttpToolFormData,
  type HttpToolFormInput,
} from "./http-tool-schema";
import { readApiError } from "@/libs/api-error";
import { needsCredentialAgain } from "./tool-edit-values";
import { HTTP_TOOL_DEFAULTS } from "../constants";
import { AdvancedBox } from "./advanced-box";
import { HttpToolStepHeading as StepHeading } from "./http-tool-step-heading";
import { ParamTable } from "./param-table";
import { CodeView } from "@repo/ui/components";
import { valueCode } from "@/utils/value-code";

export type HttpToolFormProps = {
  defaultValues: Partial<HttpToolFormData>;
  onSubmit: (data: HttpToolFormData) => Promise<void> | void;
  onCancel?: () => void;
  onTest?: (
    formData: HttpToolFormData,
    args: Record<string, unknown>,
  ) => Promise<ToolTestResult>;
  submitLabel: string;
  isSubmitting?: boolean;
  submitError?: string | null;
  trailingActions?: ReactNode;
  id?: string;
  hideActions?: boolean;
  /** On edit: the saved URL, so moving it to another origin asks for the credential again. */
  savedUrl?: string;
  /** Create in steps: only this step's fields show. Unset shows them all. */
  step?: HttpToolStep;
  /** Lets the steps check the current step before moving on. */
  ref?: Ref<HttpToolFormHandle>;
  /** A save that fails on a field in another step opens that step. */
  onInvalidStep?: (step: HttpToolStep) => void;
};

export type HttpToolStep = "about" | "params" | "test";

export type HttpToolFormHandle = {
  /** Validates the current step's fields; true when they pass. */
  validateStep: () => Promise<boolean>;
};

/** The fields each create step owns, for validation and to find an error. */
const STEP_FIELDS: Record<HttpToolStep, FieldPath<HttpToolFormInput>[]> = {
  about: ["name", "description", "httpMethod", "httpUrl"],
  params: [
    "inputSchemaRows",
    "headers",
    "auth",
    "credential",
    "timeoutMs",
    "maxRetries",
  ],
  test: [],
};
const STEP_ORDER: HttpToolStep[] = ["about", "params", "test"];

// Everything an execution needs: the schema's own keys minus the metadata.
// Derived rather than listed so a new field can't be forgotten here.
const HTTP_REQUEST_FIELDS = Object.keys(createHttpToolSchema.shape).filter(
  (key) => key !== "name" && key !== "description",
) as FieldPath<HttpToolFormInput>[];

const DEFAULT_VALUES: HttpToolFormData = {
  name: "",
  description: "",
  httpMethod: "GET",
  httpUrl: "",
  inputSchemaRows: [],
  headers: undefined,
  auth: { type: "none" },
  credential: "",
  timeoutMs: undefined,
  maxRetries: undefined,
};

export const HttpToolForm: FC<HttpToolFormProps> = ({
  defaultValues,
  onSubmit,
  onCancel,
  onTest,
  submitLabel,
  isSubmitting,
  submitError,
  trailingActions,
  id,
  hideActions,
  savedUrl,
  step,
  ref,
  onInvalidStep,
}) => {
  const { t } = useTranslation();

  // Three generics because the schema coerces: `timeoutMs`/`maxRetries` are
  // `unknown` going in and `number` coming out, so the field values and the
  // submitted payload are different types.
  const form = useForm<HttpToolFormInput, unknown, HttpToolFormData>({
    resolver: zodResolver(createHttpToolSchema),
    defaultValues: { ...DEFAULT_VALUES, ...defaultValues },
  });

  const [schemaMode, setSchemaMode] =
    useState<JsonSchemaEditorMode>("structured");
  const [headersMode, setHeadersMode] =
    useState<HeadersEditorMode>("structured");

  // Test panel state
  // `trigger()` does not set `isSubmitted`, so the row editors need their own
  // signal to start showing per-row errors after a test attempt.
  const [testAttempted, setTestAttempted] = useState(false);
  const [testArgsText, setTestArgsText] = useState("{}");
  const [testVariables, setTestVariables] = useState<Record<string, string>>(
    {},
  );
  const [testTried, setTestTried] = useState(false);
  const [testArgsError, setTestArgsError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<ToolTestResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  // Steps only: per-row errors show once the person tried to move on.
  const [stepTried, setStepTried] = useState(false);
  const show = (s: HttpToolStep) => !step || step === s;

  useImperativeHandle(ref, () => ({
    validateStep: async () => {
      setStepTried(true);
      return step ? form.trigger(STEP_FIELDS[step]) : form.trigger();
    },
  }));

  const handleSubmit = form.handleSubmit(
    async (data) => {
      if (
        needsCredentialAgain(
          savedUrl,
          data.httpUrl,
          data.auth?.type,
          data.credential,
        )
      ) {
        form.setError("credential", {
          message: t("tools.form.credentialRequiredForNewHost"),
        });
        return;
      }
      await onSubmit(data);
    },
    (errors) => {
      if (!step || !onInvalidStep) return;
      const failed = STEP_ORDER.find((s) =>
        STEP_FIELDS[s].some((field) => field.split(".")[0] in errors),
      );
      if (failed && failed !== step) onInvalidStep(failed);
    },
  );

  const handleTest = async () => {
    if (!onTest) return;
    setTestArgsError(null);
    const parsedArgs = buildTestArgs(
      testArgsText,
      testVariables,
      rowsToSchemaPayload(schemaRows),
    );
    if (!parsedArgs) {
      setTestArgsError(t("tools.test.invalidJson"));
      return;
    }
    setTestTried(true);
    if (missingPathVariables(httpUrl, parsedArgs).length > 0) return;
    await runTest(parsedArgs);
  };

  const runTest = async (parsedArgs: Record<string, unknown>) => {
    if (!onTest) return;
    // getValues() yields the raw input type, so the config has to be parsed
    // into the same coerced payload a submit would send. `httpToolTestSchema`
    // relaxes name/description — an unnamed draft is still testable.
    setTestAttempted(true);
    const config = httpToolTestSchema.safeParse(form.getValues());
    if (!config.success) {
      // Surface the offending fields inline rather than failing silently —
      // scoped to the request, so a blank name doesn't light up too.
      await form.trigger(HTTP_REQUEST_FIELDS);
      return;
    }

    setIsTesting(true);
    try {
      const result = await onTest(config.data, parsedArgs);
      setTestResult(result);
    } catch (err) {
      const msg =
        readApiError(err).message ??
        (err as A)?.message ??
        t("tools.errors.testFailed");
      setTestResult({
        status: "ERROR",
        errorMessage: msg,
        durationMs: 0,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const authType = form.watch("auth.type");
  const httpMethod = form.watch("httpMethod") ?? "GET";
  const httpUrl = form.watch("httpUrl") ?? "";
  const schemaRows = (form.watch("inputSchemaRows") as SchemaProp[]) ?? [];
  const showApiKeyFields = authType === "api_key";
  const showCredential = authType && authType !== "none";

  // Everything past the request itself: inline on edit, folded under
  // Nâng cao in the create steps.
  const advancedFields = (
    <>
      <Form.Field
        control={form.control}
        name="headers"
        render={({ field }) => (
          <Form.Item>
            <Form.Label optional>{t("tools.form.headers")}</Form.Label>
            <Form.Hint>{t("tools.form.headersHint")}</Form.Hint>
            <HeadersEditor
              value={field.value as Record<string, string> | undefined}
              onChange={field.onChange}
              mode={headersMode}
              onModeChange={setHeadersMode}
              showErrors={form.formState.isSubmitted || testAttempted}
            />
            <Form.ErrorMessage />
          </Form.Item>
        )}
      />

      <div className="grid grid-cols-2 gap-4">
        <Form.Field
          control={form.control}
          name="auth.type"
          render={({ field }) => (
            <Form.Item>
              <Form.Label>{t("tools.form.authType")}</Form.Label>
              <Form.Control>
                <Select
                  value={field.value ?? "none"}
                  onValueChange={field.onChange}
                >
                  <Select.Trigger>
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Content>
                    {AUTH_TYPES.map((type) => (
                      <Select.Item key={type} value={type}>
                        {t(`tools.form.authTypeOptions.${type}`)}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />

        {showApiKeyFields && (
          <Form.Field
            control={form.control}
            name="auth.placement"
            render={({ field }) => (
              <Form.Item>
                <Form.Label>{t("tools.form.authPlacement")}</Form.Label>
                <Form.Control>
                  <Select
                    value={field.value ?? "header"}
                    onValueChange={field.onChange}
                  >
                    <Select.Trigger>
                      <Select.Value />
                    </Select.Trigger>
                    <Select.Content>
                      {AUTH_PLACEMENTS.map((p) => (
                        <Select.Item key={p} value={p}>
                          {t(`tools.form.authPlacementOptions.${p}`)}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select>
                </Form.Control>
                <Form.ErrorMessage />
              </Form.Item>
            )}
          />
        )}
      </div>

      {showApiKeyFields && (
        <Form.Field
          control={form.control}
          name="auth.paramName"
          render={({ field }) => (
            <Form.Item>
              <Form.Label>{t("tools.form.authParamName")}</Form.Label>
              <Form.Hint>{t("tools.form.authParamNameHint")}</Form.Hint>
              <Form.Control>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  placeholder="X-API-Key"
                />
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
      )}

      {showCredential && (
        <Form.Field
          control={form.control}
          name="credential"
          render={({ field }) => (
            <Form.Item>
              <Form.Label optional>{t("tools.form.credential")}</Form.Label>
              <Form.Hint>{t("tools.form.credentialHint")}</Form.Hint>
              <Form.Control>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  type="password"
                  autoComplete="off"
                  placeholder={t("tools.form.credentialPlaceholder")}
                />
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
      )}

      <div className="grid grid-cols-2 gap-4">
        <Form.Field
          control={form.control}
          name="timeoutMs"
          render={({ field }) => (
            <Form.Item>
              <Form.Label optional>{t("tools.form.timeoutMs")}</Form.Label>
              <Form.Control>
                {/* Typed in seconds, stored in ms like the API. */}
                <Input
                  {...field}
                  value={
                    field.value === undefined || field.value === ""
                      ? ""
                      : Number(field.value) / 1000
                  }
                  onChange={(e) =>
                    field.onChange(
                      e.target.value === ""
                        ? ""
                        : Number(e.target.value) * 1000,
                    )
                  }
                  type="number"
                  min={1}
                  placeholder="10"
                />
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
        <Form.Field
          control={form.control}
          name="maxRetries"
          render={({ field }) => (
            <Form.Item>
              <Form.Label optional>{t("tools.form.maxRetries")}</Form.Label>
              <Form.Control>
                <Input
                  {...field}
                  value={field.value === undefined ? "" : String(field.value)}
                  type="number"
                  min={0}
                  max={3}
                  placeholder="0"
                />
              </Form.Control>
              <Form.ErrorMessage />
            </Form.Item>
          )}
        />
      </div>
    </>
  );
  const setRows = (rows: SchemaProp[]) =>
    form.setValue("inputSchemaRows", rows, { shouldDirty: true });
  const maxRetries = form.watch("maxRetries");
  const advancedSummary = t("tools.steps.advancedSummary", {
    seconds: Math.round(
      (Number(form.watch("timeoutMs")) || HTTP_TOOL_DEFAULTS.timeoutMs) / 1000,
    ),
    retries:
      maxRetries === undefined || maxRetries === ""
        ? HTTP_TOOL_DEFAULTS.maxRetries
        : Number(maxRetries),
  });

  return (
    <Form {...form}>
      <form
        id={id}
        onSubmit={handleSubmit}
        className={clx(
          "flex w-full flex-col gap-y-6",
          step === "test" ? "max-w-[1040px]" : "max-w-[720px]",
        )}
      >
        {step && <StepHeading step={step} method={httpMethod} url={httpUrl} />}
        {show("about") && (
          <>
            <Form.Field
              control={form.control}
              name="name"
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("tools.form.name")}</Form.Label>
                  <Form.Control>
                    <Input
                      {...field}
                      placeholder={t("tools.form.namePlaceholder")}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            <Form.Field
              control={form.control}
              name="description"
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("tools.form.description")}</Form.Label>
                  <Form.Control>
                    <NoteTextarea
                      {...field}
                      rows={3}
                      placeholder={t("tools.form.descriptionPlaceholder")}
                    />
                  </Form.Control>
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            <div className="grid grid-cols-3 gap-4">
              <Form.Field
                control={form.control}
                name="httpMethod"
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>{t("tools.form.httpMethod")}</Form.Label>
                    <Form.Control>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <Select.Trigger>
                          <Select.Value />
                        </Select.Trigger>
                        <Select.Content>
                          {HTTP_METHODS.map((method) => (
                            <Select.Item key={method} value={method}>
                              {method}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select>
                    </Form.Control>
                    <Form.ErrorMessage />
                  </Form.Item>
                )}
              />
              <div className="col-span-2">
                <Form.Field
                  control={form.control}
                  name="httpUrl"
                  render={({ field }) => (
                    <Form.Item>
                      <Form.Label>{t("tools.form.httpUrl")}</Form.Label>
                      <Form.Control>
                        <Input
                          {...field}
                          placeholder="https://api.example.com/v1/search"
                        />
                      </Form.Control>
                      <Form.ErrorMessage />
                    </Form.Item>
                  )}
                />
              </div>
            </div>
          </>
        )}
        {step ? (
          show("params") && (
            <>
              <ParamTable
                rows={schemaRows}
                onRowsChange={setRows}
                showErrors={form.formState.isSubmitted || stepTried}
                http={{ method: httpMethod, url: httpUrl }}
              />
              <AdvancedBox summary={advancedSummary}>
                {advancedFields}
                <JsonSchemaEditor
                  jsonOnly
                  rows={schemaRows}
                  onRowsChange={setRows}
                  mode="structured"
                  onModeChange={() => undefined}
                />
              </AdvancedBox>
            </>
          )
        ) : (
          <>
            <Form.Field
              control={form.control}
              name="inputSchemaRows"
              render={({ field }) => (
                <Form.Item>
                  <Form.Label>{t("tools.form.inputSchema")}</Form.Label>
                  <Form.Hint>{t("tools.form.inputSchemaHint")}</Form.Hint>
                  <JsonSchemaEditor
                    rows={(field.value as SchemaProp[]) ?? []}
                    onRowsChange={field.onChange}
                    mode={schemaMode}
                    onModeChange={setSchemaMode}
                    showErrors={form.formState.isSubmitted || testAttempted}
                    http={{ method: httpMethod, url: httpUrl }}
                  />
                  <Form.ErrorMessage />
                </Form.Item>
              )}
            />

            {advancedFields}
          </>
        )}

        {step === "test" && onTest && (
          <HttpToolTestStep
            method={httpMethod}
            url={httpUrl}
            rows={schemaRows}
            isTesting={isTesting}
            result={testResult}
            onRun={runTest}
          />
        )}

        {!step && (
          <>
            {onTest && (
              <div className="flex flex-col gap-y-3 rounded-md border border-ui-border-base bg-ui-bg-subtle p-4">
                <p className="txt-compact-small font-medium text-ui-fg-base">
                  {t("tools.test.title")}
                </p>
                <PathVariablesFields
                  url={httpUrl}
                  values={testVariables}
                  onChange={setTestVariables}
                  missing={
                    testTried
                      ? missingPathVariables(
                          httpUrl,
                          buildTestArgs(testArgsText, testVariables) ?? {},
                        )
                      : []
                  }
                />
                <div className="flex flex-col gap-y-1">
                  <label className="txt-compact-small text-ui-fg-subtle">
                    {t("tools.test.argsLabel")}
                  </label>
                  <NoteTextarea
                    value={testArgsText}
                    onChange={(e) => {
                      setTestArgsText(e.target.value);
                      setTestArgsError(null);
                    }}
                    rows={4}
                    className="font-mono text-xs"
                    placeholder="{}"
                  />
                  {testArgsError && (
                    <span className="txt-compact-xsmall text-ui-fg-error">
                      {testArgsError}
                    </span>
                  )}
                </div>
                <HttpRequestPreview
                  method={httpMethod}
                  url={httpUrl}
                  inputSchema={rowsToSchemaPayload(schemaRows)}
                  args={buildTestArgs(
                    testArgsText,
                    testVariables,
                    rowsToSchemaPayload(schemaRows),
                  )}
                />
                <div>
                  <Button
                    size="small"
                    variant="secondary"
                    type="button"
                    onClick={handleTest}
                    disabled={isTesting}
                    isLoading={isTesting}
                  >
                    {t("tools.test.runButton")}
                  </Button>
                </div>
                {testResult && (
                  <div className="rounded-md border border-ui-border-base bg-ui-bg-base p-3 flex flex-col gap-y-2">
                    <div className="flex items-center gap-x-2">
                      <Badge
                        color={
                          testResult.status === "SUCCESS"
                            ? "green"
                            : testResult.status === "TIMEOUT"
                              ? "orange"
                              : "red"
                        }
                        size="xsmall"
                      >
                        {testResult.status === "SUCCESS"
                          ? t("tools.test.result.success")
                          : testResult.status === "TIMEOUT"
                            ? t("tools.test.result.timeout")
                            : t("tools.test.result.error")}
                      </Badge>
                      <span className="txt-compact-xsmall text-ui-fg-muted">
                        {t("tools.test.result.duration", {
                          ms: testResult.durationMs,
                        })}
                      </span>
                    </div>
                    {testResult.result !== undefined && (
                      <CodeView
                        {...valueCode(testResult.result)}
                        className="max-h-[60vh] overflow-auto"
                      />
                    )}
                    {testResult.errorMessage && (
                      <CodeView
                        code={testResult.errorMessage}
                        lang="plaintext"
                        className="text-ui-fg-error max-h-[60vh] overflow-auto"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {submitError && (
          <div className="rounded-md border border-ui-border-error bg-ui-bg-subtle px-3 py-2 text-ui-fg-error txt-compact-small">
            {submitError}
          </div>
        )}

        {!hideActions && (
          <div className="flex items-center justify-between gap-x-2 pt-2">
            <div>{trailingActions}</div>
            <div className="flex items-center gap-x-2">
              {onCancel && (
                <Button type="button" variant="secondary" onClick={onCancel}>
                  {t("actions.cancel")}
                </Button>
              )}
              <Button
                type="submit"
                disabled={isSubmitting}
                isLoading={isSubmitting}
              >
                {submitLabel}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Form>
  );
};
