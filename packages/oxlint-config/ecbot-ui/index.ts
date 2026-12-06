import { eslintCompatPlugin } from "@oxlint/plugins";

import { noHandFormattedDatesRule } from "./rules/no-hand-formatted-dates.ts";

/** Ecbot UI rules that encode DESIGN.md standards the review of 2026-12-06 found drifting. */
const ecbotUiPlugin = eslintCompatPlugin({
  meta: { name: "ecbot-ui" },
  rules: {
    "no-hand-formatted-dates": noHandFormattedDatesRule,
  },
});

export default ecbotUiPlugin;
