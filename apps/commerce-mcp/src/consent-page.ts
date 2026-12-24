import type { Provider } from "./shop";

export interface ConsentPageVars {
  provider: Provider;
  redirectUri?: string;
  error?: string;
}

function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const STYLE = `
  body { font-family: system-ui, sans-serif; max-width: 480px; margin: 5vh auto; padding: 0 1rem; color: #18181b; }
  h1 { font-size: 1.4rem; margin-bottom: 0.25rem; }
  p { color: #52525b; margin-top: 0; line-height: 1.5; }
  label { display: block; margin-top: 1rem; font-size: 0.9rem; color: #3f3f46; }
  input, textarea { display: block; width: 100%; padding: 0.55rem 0.7rem; margin-top: 0.25rem; border: 1px solid #d4d4d8; border-radius: 8px; box-sizing: border-box; font: inherit; }
  button { margin-top: 1.5rem; padding: 0.6rem 1rem; background: #18181b; color: white; border: 0; border-radius: 8px; font: inherit; cursor: pointer; }
  .err { background: #fef2f2; color: #991b1b; padding: 0.75rem; border-radius: 8px; margin-bottom: 1rem; }
  .hint { font-size: 0.8rem; color: #71717a; margin-top: 0.25rem; }
`;

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>${esc(title)}</title>
  <style>${STYLE}</style>
</head>
<body>
${body}
</body>
</html>`;
}

// The form posts back to "authorize", relative to /<provider>/authorize, so
// the worker can sit under any path prefix.
export function renderConsentPage(vars: ConsentPageVars): string {
  const { provider } = vars;
  const fields = provider.fields
    .map(
      (f) => `    <label>${esc(f.label)}
      <input name="${esc(f.name)}" required autocomplete="off"${f.secret ? ' type="password"' : ""}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""} />
      ${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ""}
    </label>`,
    )
    .join("\n");
  return page(
    `Kết nối ${provider.name}`,
    `  <h1>Kết nối cửa hàng ${esc(provider.name)}</h1>
  <p>${esc(provider.help)}</p>
  ${vars.error ? `<div class="err">${esc(vars.error)}</div>` : ""}
  <form method="post" action="authorize">
    <input type="hidden" name="redirect_uri" value="${esc(vars.redirectUri ?? "")}" />
${fields}
    <button type="submit">Kết nối</button>
  </form>`,
  );
}

export function renderErrorPage(message: string): string {
  return page(
    "Không kết nối được",
    `  <h1>Không kết nối được</h1>\n  <p>${esc(message)}</p>`,
  );
}

// For an MCP client other than Ecbot, which opens the page without a
// redirect_uri: the bearer is shown to paste into the client.
export function renderBearerPage(provider: Provider, bearer: string): string {
  return page(
    `Đã kết nối ${provider.name}`,
    `  <h1>Đã kết nối ${esc(provider.name)}</h1>
  <p>Dán mã dưới đây vào MCP client của bạn, ở dạng Bearer token. Giữ mã này như mật khẩu.</p>
  <textarea rows="6" readonly>${esc(bearer)}</textarea>`,
  );
}
