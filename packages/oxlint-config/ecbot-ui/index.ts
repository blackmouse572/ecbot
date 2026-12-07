import { eslintCompatPlugin } from "@oxlint/plugins";

import { noColumnHeaderSortRule } from "./rules/no-column-header-sort.ts";
import { noHandFormattedDatesRule } from "./rules/no-hand-formatted-dates.ts";
import { noRawCodeBlockRule } from "./rules/no-raw-code-block.ts";

/** Ecbot UI rules that encode DESIGN.md standards the review of 2026-12-06 found drifting. */
const ecbotUiPlugin = eslintCompatPlugin({
  meta: { name: "ecbot-ui" },
  rules: {
    "no-column-header-sort": noColumnHeaderSortRule,
    "no-hand-formatted-dates": noHandFormattedDatesRule,
    "no-raw-code-block": noRawCodeBlockRule,
  },
});

export default ecbotUiPlugin;
