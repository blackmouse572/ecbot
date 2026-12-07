/** What the bot asked the tool, short: "ma_don: DH-261205, sdt: 0903…". */
export const toolRunArgsText = (args: Record<string, unknown>) =>
  Object.entries(args)
    .map(([key, value]) =>
      typeof value === "object" ? key : `${key}: ${String(value)}`,
    )
    .join(", ");
