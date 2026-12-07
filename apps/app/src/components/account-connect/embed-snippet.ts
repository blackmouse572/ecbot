/** The optional attributes carry public/widget.js's defaults, so the snippet
 *  works as pasted and shows the owner what to change. */
export function embedSnippet(widgetKey: string): string {
  return `<script src="${window.location.origin}/widget.js" data-widget-key="${widgetKey}" data-color="#0f766e" data-label="Chat" data-theme="light" async></script>`;
}
