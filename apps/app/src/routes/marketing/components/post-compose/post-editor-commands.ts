import { Extension, type Editor } from "@tiptap/react";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import {
  applyStyle,
  hasStyle,
  isList,
  toggleList,
  type ListKind,
  type TextStyle,
} from "./format";

/** The selected text, line by line. */
const selectedText = (state: EditorState) => {
  const { from, to } = state.selection;
  return state.doc.textBetween(from, to, "\n");
};

/** The lines the selection touches, with where each one starts. */
const selectedLines = (state: EditorState) => {
  const { from, to } = state.selection;
  const lines: { pos: number; size: number; text: string }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name !== "paragraph") return true;
    lines.push({ pos, size: node.content.size, text: node.textContent });
    return false;
  });
  return lines;
};

/** What the toolbar shows as pressed for the current selection. */
export const activeFormats = (state: EditorState) => {
  const text = selectedText(state);
  const lines = selectedLines(state).map((line) => line.text);
  return {
    bold: hasStyle(text, "bold"),
    italic: hasStyle(text, "italic"),
    strike: hasStyle(text, "strike"),
    bullet: isList(lines, "bullet"),
    number: isList(lines, "number"),
  };
};

/** Bold, italic or strike the selection, or take it off when it has it. */
export const styleSelection = (editor: Editor, style: TextStyle) => {
  const { state } = editor;
  const { from, to, empty } = state.selection;
  if (empty) return false;
  const on = !hasStyle(selectedText(state), style);
  const pieces: { start: number; end: number; text: string }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return;
    const start = Math.max(from, pos);
    const end = Math.min(to, pos + node.nodeSize);
    pieces.push({
      start,
      end,
      text: node.text.slice(start - pos, end - pos),
    });
  });
  const tr = state.tr;
  let grown = 0;
  // From the end, so earlier positions stay where they were.
  for (const piece of pieces.reverse()) {
    const next = applyStyle(piece.text, style, on);
    tr.insertText(next, piece.start, piece.end);
    grown += next.length - piece.text.length;
  }
  tr.setSelection(TextSelection.create(tr.doc, from, to + grown));
  editor.view.dispatch(tr);
  editor.view.focus();
  return true;
};

/** Make the selected lines a bullet or numbered list, or plain again. */
export const listSelection = (editor: Editor, kind: ListKind) => {
  const { state } = editor;
  const lines = selectedLines(state);
  if (!lines.length) return false;
  const next = toggleList(
    lines.map((line) => line.text),
    kind,
  );
  const tr = state.tr;
  lines
    .map((line, index) => ({ ...line, next: next[index] }))
    .reverse()
    .forEach((line) => {
      if (line.next === line.text) return;
      const start = line.pos + 1;
      if (line.next) tr.insertText(line.next, start, start + line.size);
      else tr.delete(start, start + line.size);
    });
  editor.view.dispatch(tr);
  editor.view.focus();
  return true;
};

/** Ctrl/⌘ + B, I and Shift + X, the shortcuts other editors use. */
export const PostEditorShortcuts = Extension.create({
  name: "postEditorShortcuts",
  addKeyboardShortcuts() {
    return {
      "Mod-b": () => styleSelection(this.editor, "bold"),
      "Mod-i": () => styleSelection(this.editor, "italic"),
      "Mod-Shift-x": () => styleSelection(this.editor, "strike"),
      "Mod-Shift-8": () => listSelection(this.editor, "bullet"),
      "Mod-Shift-7": () => listSelection(this.editor, "number"),
    };
  },
});
