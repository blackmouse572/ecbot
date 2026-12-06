import { defineRule } from "@oxlint/plugins";

const LOCALE_DATE_METHODS = new Set([
  "toLocaleDateString",
  "toLocaleTimeString",
]);

/**
 * Dates and times go through `useDate` or the `@repo/ui` date cells so every
 * screen shows the same format, 24-hour, in local time (DESIGN.md, "Dates and
 * times"). Hand formatting is how the app ended up with eight formats.
 */
export const noHandFormattedDatesRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow formatting dates by hand; use useDate or DateCell / CreatedAtCell from @repo/ui/table.",
    },
    messages: {
      localeMethod:
        'Format dates with `useDate` (or `DateCell` / `CreatedAtCell` from `@repo/ui/table`), not `{{name}}`. DESIGN.md, "Dates and times".',
      intlDateTimeFormat:
        'Format dates with `useDate`, not `Intl.DateTimeFormat`. DESIGN.md, "Dates and times".',
      hour12:
        'Times use the 24-hour clock: drop `hour12: true`. DESIGN.md, "Dates and times".',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const callee = node.callee;
        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.property.type === "Identifier" &&
          LOCALE_DATE_METHODS.has(callee.property.name)
        ) {
          context.report({
            node,
            messageId: "localeMethod",
            data: { name: callee.property.name },
          });
        }
      },
      NewExpression(node) {
        const callee = node.callee;
        if (
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.object.name === "Intl" &&
          callee.property.type === "Identifier" &&
          callee.property.name === "DateTimeFormat"
        ) {
          context.report({ node, messageId: "intlDateTimeFormat" });
        }
      },
      Property(node) {
        if (
          node.key.type === "Identifier" &&
          node.key.name === "hour12" &&
          node.value.type === "Literal" &&
          node.value.value === true
        ) {
          context.report({ node, messageId: "hour12" });
        }
      },
    };
  },
});
