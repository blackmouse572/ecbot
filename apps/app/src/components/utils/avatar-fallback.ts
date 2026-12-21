type AvatarFallbackOptions = {
  letterAmount?: number;
  upperCase?: boolean;
};

export function getAvatarFallback(
  name?: string,
  options?: AvatarFallbackOptions,
) {
  if (!name || name === null) {
    return "NA";
  }

  const applyCase = options?.upperCase
    ? (letter: string) => letter.toUpperCase()
    : (letter: string) => letter.toLowerCase();

  // The first letter of each word, by code point: charAt(0) would split an
  // emoji's surrogate pair into a broken glyph. Words without a leading
  // letter (emoji, symbols) are skipped.
  const initials = name
    .split(/\s+/)
    .flatMap((word) => {
      const first = Array.from(word)[0];

      return first && /\p{L}/u.test(first) ? [applyCase(first)] : [];
    })
    .slice(0, options?.letterAmount || 2) // keep only the first N words
    .join("");

  return initials || "?";
}
