import { BUSINESS_TYPES } from "./business-types";
import { GOALS, promptOf } from "./libraries";
import type { SystemOneAnswer, SystemOneQuestion } from "./suggest";

/** A marketplace toolkit as the builder's tool suggestion reads it. */
export type ToolkitSummary = {
  slug: string;
  name: string;
  description?: string;
};

export type ToolSuggestInput = {
  businessType: string;
  goals: string[];
  /** What the owner said they manage orders, stock or appointments with. */
  uses: string;
  description?: string;
};

const MAX_PICKS = 4;
const MAX_CANDIDATES = 40;
const MIN_SCORE = 0.5;
// Shorter names ("Shop", "Cal") match ordinary words in a sentence.
const MIN_NAME_LENGTH = 5;

/**
 * Tools a shop's assistant commonly uses, most likely first. Only the ones
 * the catalog has are asked about. Chat channels (Messenger, Zalo, ...) are
 * left out: those are connected as channels, not tools.
 */
const SHOP_TOOLS = [
  "kiotviet",
  "sapo",
  "pancake",
  "haravan",
  "googlesheets",
  "googlecalendar",
  "gmail",
  "hubspot",
  "notion",
  "airtable",
  "shopify",
  "woocommerce",
  "calendly",
  "cal",
  "excel",
  "googledrive",
  "googledocs",
  "outlook",
  "stripe",
  "square",
  "zoho",
  "zoho_crm",
  "pipedrive",
  "salesforce",
  "mailchimp",
  "sendgrid",
  "trello",
  "asana",
  "clickup",
  "monday",
  "slack",
  "typeform",
  "google_forms",
  "zendesk",
  "freshdesk",
  "intercom",
  "quickbooks",
  "xero",
  "dropbox",
  "one_drive",
  "canva",
  "google_maps",
  "acuity_scheduling",
];

/** What owners say that stands for a toolkit with another name. */
const ALIASES: Record<string, string[]> = {
  excel: ["googlesheets"],
  googlesheet: ["googlesheets"],
  ggsheet: ["googlesheets"],
  lichgoogle: ["googlecalendar"],
  // Shorter than MIN_NAME_LENGTH, but no common word contains it.
  sapo: ["sapo"],
};

/** Lower case, no accents, letters and digits only. */
function squash(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Catalog toolkits the owner names in their answer, in catalog order, aliases after. */
export function namedToolkits(
  uses: string,
  catalog: readonly ToolkitSummary[],
): string[] {
  const said = squash(uses);
  if (!said) return [];
  const has = new Set(catalog.map((t) => t.slug));
  const out: string[] = [];
  const add = (slug: string) => {
    if (has.has(slug) && !out.includes(slug)) out.push(slug);
  };
  for (const t of catalog) {
    const words = [squash(t.name), squash(t.slug)].filter(
      (w) => w.length >= MIN_NAME_LENGTH,
    );
    if (words.some((w) => said.includes(w))) add(t.slug);
  }
  for (const t of catalog) {
    if (!out.includes(t.slug)) continue;
    for (const alias of ALIASES[squash(t.slug)] ?? []) add(alias);
  }
  for (const [word, slugs] of Object.entries(ALIASES)) {
    if (said.includes(word)) slugs.forEach(add);
  }
  return out;
}

/** The toolkits to ask about: the named ones, then the usual shop tools the catalog has. */
export function toolCandidates(
  named: readonly string[],
  catalog: readonly ToolkitSummary[],
): string[] {
  const has = new Set(catalog.map((t) => t.slug));
  const out = [...named];
  for (const slug of SHOP_TOOLS) {
    if (out.length >= MAX_CANDIDATES) break;
    if (has.has(slug) && !out.includes(slug)) out.push(slug);
  }
  return out;
}

const firstSentence = (text: string) => text.split(/(?<=\.)\s/)[0] ?? text;

/** The shop, its assistant's jobs and the software it uses, for the decision model. */
export function toolState(input: ToolSuggestInput): string {
  const type = BUSINESS_TYPES.find((t) => t.id === input.businessType);
  const jobs = input.goals.map((g) => firstSentence(promptOf(GOALS, g)));
  return [
    `A ${type?.promptLabel ?? "business"} with a chat assistant that talks to its customers.`,
    jobs.length ? `The assistant's jobs: ${jobs.join(" ")}` : "",
    `The owner manages orders, stock or appointments with: ${input.uses.trim() || "nothing named"}.`,
    input.description?.trim()
      ? `The owner's own words: ${input.description.trim()}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** One yes-or-no question per candidate: would the assistant use this toolkit? */
export function buildToolQuestions(
  candidates: readonly string[],
  catalog: readonly ToolkitSummary[],
): Record<string, SystemOneQuestion> {
  const bySlug = new Map(catalog.map((t) => [t.slug, t]));
  return Object.fromEntries(
    candidates.map((slug) => {
      const t = bySlug.get(slug);
      const name = t?.name ?? slug;
      const what = t?.description ? ` (${t.description.slice(0, 160)})` : "";
      return [
        slug,
        {
          type: "noul",
          instructions:
            `Would this shop's chat assistant use ${name}${what} to do its jobs? ` +
            `Score high when the owner already uses ${name}, or when it replaces what they use now ` +
            `(Google Sheets for an Excel file). Score low when it does not help with the jobs.`,
        },
      ];
    }),
  );
}

/** The named toolkits first, then the likely ones by score, at most four. */
export function pickTools(
  answers: Record<string, SystemOneAnswer>,
  named: readonly string[],
): string[] {
  const scored = Object.entries(answers)
    .flatMap(([slug, a]) =>
      a.type === "noul" && a.noul >= MIN_SCORE && !named.includes(slug)
        ? [{ slug, score: a.noul }]
        : [],
    )
    .sort((a, b) => b.score - a.score)
    .map((x) => x.slug);
  return [...named, ...scored].slice(0, MAX_PICKS);
}

/** Instructions for one line per picked tool on what the assistant would do with it. */
export function buildToolReasonsAsk(
  picks: readonly string[],
  catalog: readonly ToolkitSummary[],
  language: string,
): string {
  const bySlug = new Map(catalog.map((t) => [t.slug, t]));
  const list = picks
    .map((slug) => `${slug}: ${bySlug.get(slug)?.name ?? slug}`)
    .join("\n");
  return [
    `For each tool below, write one short line (at most 12 words) in ${language === "vi" ? "Vietnamese" : "English"} for the shop owner,`,
    "saying what their chat assistant would do with it for this shop. Mention it when the owner already uses the tool",
    "or when it replaces what they use. Plain words, no em dashes, no quotes.",
    "Answer with exactly one line per tool, as `slug: line`.",
    "",
    list,
  ].join("\n");
}

/** One line per picked slug from the drafted text; anything else is dropped. */
export function readToolReasons(
  text: string,
  picks: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split("\n")) {
    const match = /^[\s\-*•]*`?([a-z0-9_]+)`?\s*:\s*(.+)$/.exec(raw);
    if (!match) continue;
    const [, slug, line] = match;
    if (!slug || !line || !picks.includes(slug) || out[slug]) continue;
    out[slug] = line.replace(/\s*[—–]\s*/g, ", ").trim();
  }
  return out;
}
