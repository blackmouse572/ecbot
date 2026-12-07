import { NoteTextarea } from "@/components/common/note-textarea";
import { Badge, Button, Drawer } from "@medusajs/ui";
import type { ToolResponseDto } from "@repo/client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useTestSavedTool, type ToolTestResult } from "@/hooks/api/tools";
import { HttpRequestPreview } from "../../components/http-request-preview";
import { PathVariablesFields } from "../../components/path-variables-fields";
import {
  buildTestArgs,
  missingPathVariables,
} from "../../components/test-args";

type ToolTestDrawerProps = {
  item: ToolResponseDto;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Chạy thử: call the saved HTTP tool with sample values and see the reply. */
export const ToolTestDrawer = ({
  item,
  open,
  onOpenChange,
}: ToolTestDrawerProps) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { testTool, isPending } = useTestSavedTool(workspaceSlug, item.id);

  const [argsText, setArgsText] = useState("{}");
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [argsError, setArgsError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<ToolTestResult | null>(null);

  const handleRun = async () => {
    setArgsError(null);
    const parsedArgs = buildTestArgs(argsText, variables, item.httpInputSchema);
    if (!parsedArgs) {
      setArgsError(t("tools.test.invalidJson"));
      return;
    }
    setTried(true);
    if (missingPathVariables(item.httpUrl ?? "", parsedArgs).length > 0) {
      return;
    }
    try {
      const res = await testTool(parsedArgs);
      const data = (res?.data as A)?.data as ToolTestResult | undefined;
      if (data) {
        setTestResult(data);
      }
    } catch (err) {
      const msg =
        (err as A)?.body?.message ?? (err as A)?.message ?? "Unknown error";
      setTestResult({
        status: "ERROR",
        errorMessage: msg,
        durationMs: 0,
      });
    }
  };

  const handleArgsChange = (value: string) => {
    setArgsText(value);
    setArgsError(null);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>{t("tools.test.title")}</Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="overflow-y-auto">
          <div className="flex flex-col gap-y-3">
            <PathVariablesFields
              url={item.httpUrl ?? ""}
              values={variables}
              onChange={setVariables}
              missing={
                tried
                  ? missingPathVariables(
                      item.httpUrl ?? "",
                      buildTestArgs(argsText, variables) ?? {},
                    )
                  : []
              }
            />
            <div className="flex flex-col gap-y-1">
              <label className="txt-compact-small font-medium text-ui-fg-subtle">
                {t("tools.test.argsLabel")}
              </label>
              <NoteTextarea
                value={argsText}
                onChange={(e) => handleArgsChange(e.target.value)}
                rows={4}
                className="font-mono text-xs"
                placeholder="{}"
              />
              {argsError && (
                <span className="txt-compact-xsmall text-ui-fg-error">
                  {argsError}
                </span>
              )}
            </div>
            <HttpRequestPreview
              method={item.httpMethod ?? "POST"}
              url={item.httpUrl ?? ""}
              inputSchema={item.httpInputSchema}
              args={buildTestArgs(argsText, variables, item.httpInputSchema)}
            />
            <div>
              <Button
                size="small"
                variant="secondary"
                onClick={handleRun}
                disabled={isPending}
                isLoading={isPending}
              >
                {t("tools.test.runButton")}
              </Button>
            </div>
            {testResult && (
              <div className="rounded-md border border-ui-border-base bg-ui-bg-subtle p-3 flex flex-col gap-y-2">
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
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all text-ui-fg-base overflow-auto max-h-64">
                    {typeof testResult.result === "string"
                      ? testResult.result
                      : JSON.stringify(testResult.result, null, 2)}
                  </pre>
                )}
                {testResult.errorMessage && (
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all text-ui-fg-error overflow-auto max-h-64">
                    {testResult.errorMessage}
                  </pre>
                )}
              </div>
            )}
          </div>
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  );
};
