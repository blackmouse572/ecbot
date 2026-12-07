/* The one rule for "/docs" links. Docs pages are served under a locale
 * (/en/docs/x); the bare /docs/x path only answers with a redirect. Files
 * (llms.txt, md copies, og images, search.json) live under bare /docs.
 *
 * Plain JS so the build script (scripts/postbuild.mjs) and the Worker can
 * import it too. Every caller goes through these helpers. */

export const docsRoute = "/docs";

/** A /docs page path without a locale. A file (extension on the last
 * segment) is not a page. */
export function isDocsPagePath(/** @type {string} */ pathname) {
  if (pathname !== docsRoute && !pathname.startsWith(`${docsRoute}/`))
    return false;
  const last = pathname.split("/").at(-1) ?? "";
  return !last.includes(".");
}

/** "/docs/x#y" -> "/vi/docs/x#y"; any other href is returned unchanged. */
export function localizeDocsHref(
  /** @type {string} */ href,
  /** @type {string} */ lang,
) {
  const [, pathname = "", rest = ""] = href.match(/^([^?#]*)(.*)$/s) ?? [];
  if (!isDocsPagePath(pathname)) return href;
  return `/${lang}${pathname.replace(/\/$/, "")}${rest}`;
}

/** Localizes every root-relative docs page link in a Markdown text. */
export function localizeDocsLinks(
  /** @type {string} */ md,
  /** @type {string} */ lang,
) {
  return md.replace(
    /\]\((\/[^)\s]*)\)/g,
    (_, href) => `](${localizeDocsHref(href, lang)})`,
  );
}

/** Absolute links to docs pages without a locale, e.g. in the built Markdown
 * copies. Each one is a redirect that search engines report. */
export function findUnlocalizedDocsLinks(
  /** @type {string} */ text,
  /** @type {string} */ siteUrl,
) {
  const found = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf(`${siteUrl}${docsRoute}`, from);
    if (start < 0) return found;
    const url = text.slice(start).match(/^[^\s)\]>"'`]+/)?.[0] ?? "";
    from = start + url.length;
    const pathname = url.slice(siteUrl.length).replace(/[?#].*$/s, "");
    if (isDocsPagePath(pathname)) found.push(url);
  }
}
