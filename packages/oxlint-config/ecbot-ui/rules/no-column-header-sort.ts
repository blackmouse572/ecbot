import { defineRule } from "@oxlint/plugins";

const HEADER_SORT_METHODS = new Set([
  "toggleSorting",
  "getToggleSortingHandler",
]);

/**
 * Lists sort with the sort button next to search (`orderBy` on `_DataTable`,
 * `DataTableOrderBy`), never by clicking a column title (DESIGN.md, "Lists and
 * tables"). One place to sort keeps every list the same.
 */
export const noColumnHeaderSortRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow sorting from column headers; pass orderBy to the data table to get its sort button.",
    },
    messages: {
      ariaSort:
        'Column titles don\'t sort: pass `orderBy` to the data table for its sort button. DESIGN.md, "Lists and tables".',
      toggle:
        'Column titles don\'t sort: drop `{{name}}` and pass `orderBy` to the data table for its sort button. DESIGN.md, "Lists and tables".',
    },
  },
  createOnce(context) {
    return {
      JSXAttribute(node) {
        if (
          node.name.type === "JSXIdentifier" &&
          node.name.name === "aria-sort"
        ) {
          context.report({ node, messageId: "ariaSort" });
        }
      },
      CallExpression(node) {
        const callee = node.callee;
        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.property.type === "Identifier" &&
          HEADER_SORT_METHODS.has(callee.property.name)
        ) {
          context.report({
            node,
            messageId: "toggle",
            data: { name: callee.property.name },
          });
        }
      },
    };
  },
});
