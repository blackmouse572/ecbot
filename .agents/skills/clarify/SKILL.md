---
name: clarify
description: "Rewrite unclear UI copy so users know what happened and what to do next. Use when writing or reviewing labels, buttons, errors, empty states, toasts, confirmations or form help in apps/app, or when copy reads vague, jargony or inconsistent."
metadata:
  internal: true
  source: "pbakaus/impeccable reference/clarify.md (v4.13.16, a5e8518), Apache-2.0; see NOTICE.md"
---

# Clarify

Rewrite unclear interface text so the user knows what happened, what matters, and what to do next. Keep the factual meaning, the product terms and the brand voice.

**DESIGN.md §2 (Content and Glossary) is the house style and wins where this skill differs.** This skill is the method; DESIGN.md is the rulebook. Domain words come from `CONTEXT.md`.

## Steps

1. **Read the whole path.** Open the screen or flow and every string on it, in both `apps/app/src/i18n/translations/vi.json` and `en.json`, plus API messages it shows (`apps/api/src/languages/{lang}/`). Judge strings in their flow, not one by one.
2. **Audit.** List each problem you find: ambiguous nouns or verbs, internal jargon, raw system values, vague states or outcomes, missing consequence, recovery or timing, terms that drift from the Glossary or `CONTEXT.md`, headings and hints that repeat each other, text that breaks at real widths, tone that ignores stress or risk. Done when every string on the path is either listed or judged fine.
3. **Set the hierarchy** for each state: the one fact the user needs now, the next action, the context that changes the decision, the tone for this moment. Say each idea once. If the heading explains the state, the subtitle adds a new fact or goes.
4. **Rewrite** by function (below), Vietnamese first, then English with the same meaning. Ask before changing a factual claim, a legal meaning, or a term that may be domain-specific.
5. **Verify** (below), then run `pnpm --filter app exec vitest run src/i18n` so the vi glossary test checks your spellings.

## Rewrite by function

### Actions and navigation

A button names the verb and object when the outcome isn't obvious ("Tạo trợ lý", not "OK"). Labels describe what happens, not the gesture. One concept keeps one noun and one verb across the product.

Destructive actions name the object and the consequence. Prefer undo over confirmation when recovery is safe (DESIGN.md "Errors and recovery"). When a confirmation is needed, name the action in both the message and the button, never "Có / Không" or "OK".

### Forms

Labels stay visible; a placeholder is an example, not a label. State format and eligibility before submit. Explain why you ask for something only when it isn't obvious. Validation (from the zod schema) says what needs attention and how to fix it, without blaming the user.

### Errors and permissions

An actionable error answers: what failed, why (when known and useful), and how to recover or what remains possible. A time helps: "Token hết hạn từ 14:20. Kết nối lại." Internal codes are never the main message. Don't promise a cause or fix the system can't know. Privacy, payment, deletion, lost access and blocked work get a serious tone: warm is fine, jokes are not.

### Loading, empty and success states

Loading text names the real operation and is honest about a long wait; never invent progress. An empty state tells apart first use, no results, active filters, no permission and failure, and offers the next useful action (`NoRecords` with one action). Success confirms the outcome in the past tense ("Đã tạo trợ lý") and mentions what comes next only when it changes what the user should do.

### Help text

Helper text answers a question the user would ask; it never restates the control. Link text makes sense on its own. Icon-only controls get an accessible name.

## Localization and accessibility

- Write whole translatable messages with i18next interpolation (`{{count}}`), never strings glued from fragments, so word order can change per language.
- Plurals use i18next plural keys; numbers and prices follow the locale.
- Vietnamese runs 20 to 40% longer than English: leave room instead of abbreviating.
- Alt text carries the image's information; decorative images get empty alt.
- Screen-reader names match the visible label.
- Meaning never rides on colour, icon or punctuation alone.

## Verify

Read the flow in context and check:

- a new shop owner understands it without knowing how Ecbot works inside;
- every error, empty state and decision point ends in an action;
- facts are right and terms match the Glossary and `CONTEXT.md`;
- it scans at mobile width and 200% zoom;
- long names, Vietnamese length, plurals and dynamic values fit;
- tone fits the consequence;
- DESIGN.md §2 holds: punctuation with commas, colons, periods or parentheses, no emoji, no filler, no raw system values.

The final copy is as short as it can be without losing meaning or recovery.
