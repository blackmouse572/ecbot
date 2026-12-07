import { defineRule } from "@oxlint/plugins";

/**
 * Code (embed snippets, JSON, requests, tool output) shows through `CodeView`
 * from `@repo/ui/components`, which colours it with TanStack Highlight in the
 * design-system palette (DESIGN.md, "Code"). A bare `<pre>` or Medusa's
 * `CodeBlock` looks different on every page.
 */
export const noRawCodeBlockRule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow <pre> and Medusa's CodeBlock; show code with CodeView from @repo/ui/components.",
    },
    messages: {
      pre: 'Show code with `CodeView` from `@repo/ui/components`; plain text needs no `<pre>` (use `whitespace-pre-wrap`). DESIGN.md, "Code".',
      codeBlock:
        'Use `CodeView` from `@repo/ui/components` instead of Medusa\'s `CodeBlock`. DESIGN.md, "Code".',
    },
  },
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type === "JSXIdentifier" && node.name.name === "pre") {
          context.report({ node, messageId: "pre" });
        }
      },
      ImportDeclaration(node) {
        if (node.source.value !== "@medusajs/ui") return;
        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportSpecifier" &&
            specifier.imported.type === "Identifier" &&
            specifier.imported.name === "CodeBlock"
          ) {
            context.report({ node: specifier, messageId: "codeBlock" });
          }
        }
      },
    };
  },
});
