/**
 * A tool's input or output as readable text. MCP tools answer with
 * `[{ type: "text", text }]`: show that text itself, with its line breaks,
 * instead of an escaped JSON string.
 */
export const toolRunValueText = (value: unknown): string => {
  if (typeof value === "string") return value;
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
    return value.map((part) => (part as { text: string }).text).join("\n\n");
  }
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
};

/** A run's length in seconds, in the reader's own number style: "2,46". */
export const toolRunSeconds = (ms: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    ms / 1000,
  );
