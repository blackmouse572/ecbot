import type { HighlightTokenClass } from "@tanstack/highlight/core";

/**
 * Token colours from the design system's tag ramps, so code follows the
 * light and dark themes like every other coloured label.
 */
export const codeTokenClass: Record<HighlightTokenClass, string> = {
  attr: "text-ui-tag-blue-text",
  "code-inline": "text-ui-tag-orange-text",
  command: "text-ui-tag-purple-text",
  comment: "text-ui-fg-muted",
  deleted: "text-ui-tag-red-text",
  function: "text-ui-tag-purple-text",
  heading: "text-ui-tag-blue-text",
  inserted: "text-ui-tag-green-text",
  keyword: "text-ui-tag-red-text",
  link: "text-ui-tag-blue-text",
  literal: "text-ui-tag-blue-text",
  meta: "text-ui-fg-muted",
  number: "text-ui-tag-blue-text",
  operator: "text-ui-fg-subtle",
  property: "text-ui-tag-blue-text",
  selector: "text-ui-tag-green-text",
  string: "text-ui-tag-green-text",
  tag: "text-ui-tag-purple-text",
  type: "text-ui-tag-orange-text",
  variable: "text-ui-tag-orange-text",
};
