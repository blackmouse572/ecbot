import { NoteTextarea } from "@/components/common/note-textarea";
import type { ToolTestResult } from "@/hooks/api/tools";
import { IconPlayerPlay } from "@tabler/icons-react";
import { Button, Container, Heading, Input, Label, Text } from "@medusajs/ui";
import { type FC, useState } from "react";
import { useTranslation } from "react-i18next";
import { HttpRequestPreview } from "./http-request-preview";
import { rowsToSchemaPayload } from "./http-tool-payload";
import type { SchemaProp } from "./json-schema-editor";
import {
  buildTestArgs,
  fieldTestArgs,
  missingPathVariables,
  type TestField,
  testFields,
} from "./test-args";
import { ToolTestResultCard } from "./tool-test-result-card";

type Props = {
  method: string;
  url: string;
  rows: SchemaProp[];
  isTesting: boolean;
  result: ToolTestResult | null;
  onRun: (args: Record<string, unknown>) => void;
};

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "";

/** A box's text for a value read back from the JSON. */
const boxText = (value: unknown) =>
  typeof value === "string"
    ? value
    : Array.isArray(value)
      ? value.join(", ")
      : JSON.stringify(value);

/**
 * Create step 3: one box per step-2 field (JSON on request), the request it
 * sends, and what came back, side by side.
 */
export const HttpToolTestStep: FC<Props> = ({
  method,
  url,
  rows,
  isTesting,
  result,
  onRun,
}) => {
  const { t } = useTranslation();
  const fields = testFields(rows, url);
  const schema = rowsToSchemaPayload(rows);
  const [values, setValues] = useState<Record<string, string>>({});
  const [jsonMode, setJsonMode] = useState(false);
  const [argsText, setArgsText] = useState("{}");
  const [tried, setTried] = useState(false);
  // JSON args with no box: kept through a switch to the boxes and back.
  const [extraArgs, setExtraArgs] = useState<Record<string, unknown>>({});

  const args = jsonMode
    ? buildTestArgs(argsText, {}, schema)
    : { ...extraArgs, ...fieldTestArgs(fields, values) };
  const missing = (shown: TestField[]) =>
    shown.flatMap((field) =>
      field.required && (!args || isEmpty(args[field.key])) ? [field.key] : [],
    );
  const missingInUrl = args ? missingPathVariables(url, args) : [];

  const missingKeys = tried && !jsonMode ? missing(fields) : [];
  const missingInJson = tried && jsonMode ? missingInUrl : [];

  const toggleJson = () => {
    if (jsonMode) {
      const parsed = buildTestArgs(argsText, {}, schema) ?? {};
      const boxed = new Set(fields.map((field) => field.key));
      setValues(
        Object.fromEntries(
          Object.entries(parsed).map(([key, value]) => [key, boxText(value)]),
        ),
      );
      setExtraArgs(
        Object.fromEntries(
          Object.entries(parsed).filter(([key]) => !boxed.has(key)),
        ),
      );
    } else {
      setArgsText(JSON.stringify(args, null, 2));
    }
    setJsonMode(!jsonMode);
  };

  const run = () => {
    setTried(true);
    if (!args || missingInUrl.length > 0) return;
    if (!jsonMode && missing(fields).length > 0) return;
    onRun(args);
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
      <Container className="divide-y p-0">
        <div className="flex min-h-12 items-center justify-between gap-x-3 px-4 py-2">
          <Heading level="h3">{t("tools.test.fieldsTitle")}</Heading>
          <Button
            size="small"
            variant="transparent"
            type="button"
            className="text-ui-fg-interactive"
            onClick={toggleJson}
          >
            {jsonMode ? t("tools.test.editFields") : t("tools.test.editJson")}
          </Button>
        </div>
        <div className="flex flex-col gap-y-4 p-4">
          {jsonMode ? (
            <div className="flex flex-col gap-y-1">
              <NoteTextarea
                aria-label={t("tools.test.argsLabel")}
                value={argsText}
                onChange={(e) => setArgsText(e.target.value)}
                rows={8}
                className="font-mono text-xs"
                placeholder="{}"
              />
              {!args && (
                <Text size="xsmall" className="text-ui-fg-error">
                  {t("tools.test.invalidJson")}
                </Text>
              )}
              {missingInJson.length > 0 && (
                <Text size="xsmall" className="text-ui-fg-error">
                  {t("tools.test.missingInJson", {
                    names: missingInJson.join(", "),
                  })}
                </Text>
              )}
            </div>
          ) : (
            fields.map((field) => {
              const invalid = missingKeys.includes(field.key);
              return (
                <div key={field.key} className="flex flex-col gap-y-1.5">
                  <Label
                    htmlFor={`test-field-${field.key}`}
                    size="small"
                    weight="plus"
                    className="flex flex-wrap items-center gap-x-1.5"
                  >
                    {field.description || field.key}
                    {field.description && (
                      <code className="code-label bg-ui-bg-subtle text-ui-fg-muted rounded px-1">
                        {field.key}
                      </code>
                    )}
                    <span className="text-ui-fg-muted txt-compact-xsmall font-normal">
                      {field.required
                        ? t("tools.test.required")
                        : t("tools.test.optional")}
                    </span>
                  </Label>
                  <Input
                    id={`test-field-${field.key}`}
                    size="small"
                    value={values[field.key] ?? ""}
                    aria-invalid={invalid || undefined}
                    onChange={(e) =>
                      setValues({ ...values, [field.key]: e.target.value })
                    }
                  />
                  {invalid && (
                    <Text size="xsmall" className="text-ui-fg-error">
                      {t("tools.test.variableRequired")}
                    </Text>
                  )}
                </div>
              );
            })
          )}
          <HttpRequestPreview
            method={method}
            url={url}
            inputSchema={schema}
            args={args}
          />
          <div>
            <Button
              size="small"
              variant="secondary"
              type="button"
              onClick={run}
              isLoading={isTesting}
            >
              <IconPlayerPlay size={15} />
              {t("tools.test.runButton")}
            </Button>
          </div>
        </div>
      </Container>
      <ToolTestResultCard result={result} />
    </div>
  );
};
