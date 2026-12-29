/**
 * Channels post plain text, so "bold" and "italic" are Unicode letters that
 * look styled everywhere (𝗹𝗶𝗸𝗲 𝘁𝗵𝗶𝘀), strikethrough is a combining stroke, and
 * lists are "•" and "1." lines. Vietnamese accents ride along as combining
 * marks on the styled letter.
 */
export type TextStyle = "bold" | "italic" | "strike";
export type ListKind = "bullet" | "number";

const STROKE = "\u0336";

/** Mathematical sans-serif ranges: capitals, small letters, digits. */
const RANGES = {
  bold: { upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec },
  italic: { upper: 0x1d608, lower: 0x1d622, digit: null },
} as const;

const styleOf = (code: number): "bold" | "italic" | null => {
  for (const style of ["bold", "italic"] as const) {
    const { upper, lower, digit } = RANGES[style];
    if (code >= upper && code < upper + 26) return style;
    if (code >= lower && code < lower + 26) return style;
    if (digit !== null && code >= digit && code < digit + 10) return style;
  }
  return null;
};

const plainOf = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  const style = styleOf(code);
  if (!style) return char;
  const { upper, lower, digit } = RANGES[style];
  if (code >= upper && code < upper + 26)
    return String.fromCharCode(65 + code - upper);
  if (code >= lower && code < lower + 26)
    return String.fromCharCode(97 + code - lower);
  return String.fromCharCode(48 + code - (digit ?? 0));
};

const styledOf = (char: string, style: "bold" | "italic") => {
  const { upper, lower, digit } = RANGES[style];
  if (/[A-Z]/.test(char))
    return String.fromCodePoint(upper + char.charCodeAt(0) - 65);
  if (/[a-z]/.test(char))
    return String.fromCodePoint(lower + char.charCodeAt(0) - 97);
  if (digit !== null && /[0-9]/.test(char))
    return String.fromCodePoint(digit + char.charCodeAt(0) - 48);
  return char;
};

const toPlain = (text: string) =>
  Array.from(text).map(plainOf).join("").normalize("NFC");

const isMark = (char: string) => /\p{M}/u.test(char);

/** True when the text has something to style and all of it already is. */
export const hasStyle = (text: string, style: TextStyle) => {
  const chars = Array.from(text.normalize("NFD"));
  if (style === "strike") {
    // Each letter with the marks after it; every one needs the stroke.
    const letters: string[][] = [];
    for (const char of chars) {
      if (isMark(char)) letters.at(-1)?.push(char);
      else letters.push(/\s/.test(char) ? [] : [char]);
    }
    const filled = letters.filter((marks) => marks.length);
    return filled.length > 0 && filled.every((marks) => marks.includes(STROKE));
  }
  let styled = 0;
  for (const char of chars) {
    const found = styleOf(char.codePointAt(0) ?? 0);
    if (found === style) styled += 1;
    else if (found || /[A-Za-z0-9]/.test(char)) return false;
  }
  return styled > 0;
};

/** Put the style on the text (on) or take it off. */
export const applyStyle = (text: string, style: TextStyle, on: boolean) => {
  if (style === "strike") {
    const bare = text.split(STROKE).join("");
    if (!on) return bare.normalize("NFC");
    return Array.from(bare.normalize("NFD"))
      .map((char) => (isMark(char) || /\s/.test(char) ? char : char + STROKE))
      .join("");
  }
  if (!on) return toPlain(text);
  return Array.from(toPlain(text).normalize("NFD"))
    .map((char) => styledOf(char, style))
    .join("");
};

/** Style the text, or take the style off when all of it already has it. */
export const toggleStyle = (text: string, style: TextStyle) =>
  applyStyle(text, style, !hasStyle(text, style));

const BULLET = /^• /;
const NUMBER = /^\d+\. /;

/** Make the lines a list, or plain lines again when they already are one. */
export const toggleList = (lines: string[], kind: ListKind) => {
  if (isList(lines, kind))
    return lines.map((line) =>
      line.replace(kind === "bullet" ? BULLET : NUMBER, ""),
    );
  let count = 0;
  return lines.map((line) => {
    if (!line.trim()) return line;
    count += 1;
    const bare = line.replace(BULLET, "").replace(NUMBER, "");
    return kind === "bullet" ? `• ${bare}` : `${count}. ${bare}`;
  });
};

/** True when every filled line is already this kind of list. */
export const isList = (lines: string[], kind: ListKind) => {
  const filled = lines.filter((line) => line.trim());
  return (
    filled.length > 0 &&
    filled.every((line) => (kind === "bullet" ? BULLET : NUMBER).test(line))
  );
};
