// Small text helpers shared by the providers.

export function isPhone(q: string): boolean {
  return /^\+?[\d\s.-]{8,}$/.test(q.trim());
}

// Vietnamese names put the given name last: "Nguyễn Văn An" -> An.
export function splitName(full: string) {
  const parts = full.trim().split(/\s+/);
  const first_name = parts.pop() ?? "";
  return { first_name, last_name: parts.join(" ") || undefined };
}

/** Joins the non-empty parts, or undefined when there are none. */
export function join(parts: unknown[], sep = ", "): string | undefined {
  const s = parts.filter((p) => p != null && String(p).trim()).join(sep);
  return s || undefined;
}

// Accent-insensitive match, so "ha noi" finds "Hà Nội".
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}
