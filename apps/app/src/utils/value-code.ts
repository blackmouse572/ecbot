import type { CodeLanguage } from "@repo/ui/components";

/**
 * A tool input, output or error as code: objects and JSON text pretty-printed
 * as JSON, anything else as plain text.
 */
export function valueCode(value: unknown): {
  code: string;
  lang: CodeLanguage;
} {
  const parsed = typeof value === "string" ? parseJson(value) : value;

  if (parsed !== null && typeof parsed === "object") {
    return { code: JSON.stringify(parsed, null, 2), lang: "json" };
  }

  return { code: String(value), lang: "plaintext" };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
