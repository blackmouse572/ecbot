import { createHighlighter } from "@tanstack/highlight/core";
import { css } from "@tanstack/highlight/languages/css";
import { html } from "@tanstack/highlight/languages/html";
import { http } from "@tanstack/highlight/languages/http";
import { js } from "@tanstack/highlight/languages/js";
import { json } from "@tanstack/highlight/languages/json";
import { shell } from "@tanstack/highlight/languages/shell";

/** Languages the app shows. html needs js and css for <script> and <style>. */
export type CodeLanguage =
  "html" | "css" | "js" | "json" | "shell" | "http" | "plaintext";

/** One highlighter for the whole app: it has no setup step, so build it once. */
export const codeHighlighter = createHighlighter({
  languages: [css, html, http, js, json, shell],
});
