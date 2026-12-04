// The one place the app takes Textarea straight from @medusajs/ui.
// oxlint-disable-next-line no-restricted-imports
import { Textarea } from "@medusajs/ui";

/**
 * A plain textarea for short text nobody but the team reads: a note, a reason,
 * a description, JSON. Text a customer reads goes in PlainTextEditor, and text
 * the agent reads as instructions in TipTapEditor (DESIGN.md, "Text fields").
 */
export const NoteTextarea = Textarea;
