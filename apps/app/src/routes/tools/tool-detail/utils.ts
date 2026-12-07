/** What the bot asked the tool, short: "ma_don: DH-261205, sdt: 0903…". */
export const toolRunArgsText = (args: Record<string, unknown>) =>
  Object.entries(args)
    .map(([key, value]) =>
      typeof value === "object" ? key : `${key}: ${String(value)}`,
    )
    .join(", ");

/** A run's length in seconds, in the reader's own number style: "0,42". */
export const toolRunSeconds = (ms: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    ms / 1000,
  );
