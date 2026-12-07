import { valueCode } from "@/utils/value-code";

/**
 * A tool's input or output as code. MCP tools answer with
 * `[{ type: "text", text }]`: show that text itself, with its line breaks,
 * instead of an escaped JSON string (or as JSON when the text is JSON).
 */
export const toolRunValueCode = (value: unknown) => {
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (part) =>
        part &&
        typeof part === "object" &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    )
  ) {
    return valueCode(
      value.map((part) => (part as { text: string }).text).join("\n\n"),
    );
  }
  return valueCode(value);
};

/** A run's length in seconds, in the reader's own number style: "2,46". */
export const toolRunSeconds = (ms: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    ms / 1000,
  );

/** A run's name on an agent's list: the tool, then the MCP action it ran.
 * An HTTP tool's action is the tool itself, so it shows once. */
export const toolRunTitle = (toolName?: string, actionName?: string) =>
  [toolName, actionName && actionName !== toolName ? actionName : undefined]
    .filter(Boolean)
    .join(" · ") ||
  actionName ||
  "";
