/** "MA" for "Trần Minh Anh": the last two words, as Vietnamese names go. */
export const nameInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase() || "?";
