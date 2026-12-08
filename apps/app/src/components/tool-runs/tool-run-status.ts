/** How a tool run's status reads: its badge colour and its label key. */
export const TOOL_RUN_STATUS = {
  SUCCESS: { color: "green", label: "tools.test.result.success" },
  ERROR: { color: "red", label: "tools.test.result.error" },
  TIMEOUT: { color: "orange", label: "tools.test.result.timeout" },
} as const;
