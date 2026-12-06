/**
 * Preset user avatars: DiceBear "thumbs", the style the API already uses for
 * a new user's default avatar (`HelperAvatarService.generateUserAvatar`). A
 * preset is a face (seed) and a colour. The API only accepts URLs in exactly
 * this shape (`USER_PRESET_AVATAR_PATTERN`), so build them here, never with
 * URLSearchParams, which would escape the commas.
 */
const USER_AVATAR_BASE_URL = "https://api.dicebear.com/10.x/thumbs/svg";

export const USER_AVATAR_PRESETS = [
  "aurora",
  "coral",
  "ember",
  "fern",
  "lagoon",
  "lilac",
  "nova",
  "quartz",
] as const;

/**
 * Grey is the API's default palette; the rest pair a tag colour's light
 * background with its text colour (DESIGN.md tag colours).
 */
export const USER_AVATAR_COLORS = [
  {
    id: "grey",
    background: "343437,5e5e62,8c8c90,b6b6b9",
    shape: "c4c4c8,9a9a9e,6e6e72",
    swatch: ["b6b6b9", "6e6e72"],
  },
  { id: "blue", background: "dbeafe", shape: "1d4ed8" },
  { id: "red", background: "ffe4e6", shape: "be123c" },
  { id: "orange", background: "ffedd5", shape: "c2410c" },
  { id: "green", background: "d1fae5", shape: "047857" },
  { id: "cyan", background: "cffafe", shape: "0e7490" },
  { id: "purple", background: "ede9fe", shape: "6d28d9" },
  { id: "yellow", background: "fef9c3", shape: "a16207" },
  { id: "pink", background: "fce7f3", shape: "be185d" },
] as const;

export type UserAvatarColor = (typeof USER_AVATAR_COLORS)[number]["id"];

export interface UserAvatarPreset {
  seed: string;
  color: UserAvatarColor;
}

export function userAvatarUrl({ seed, color }: UserAvatarPreset): string {
  const palette =
    USER_AVATAR_COLORS.find((entry) => entry.id === color) ??
    USER_AVATAR_COLORS[0];

  return `${USER_AVATAR_BASE_URL}?seed=${seed}&backgroundColor=${palette.background}&shapeColor=${palette.shape}`;
}

/** The two halves of a colour's swatch: background, then face. */
export function userAvatarSwatch(color: UserAvatarColor): [string, string] {
  const palette = USER_AVATAR_COLORS.find((entry) => entry.id === color);

  if (palette && "swatch" in palette) {
    return [`#${palette.swatch[0]}`, `#${palette.swatch[1]}`];
  }

  return [`#${palette?.background}`, `#${palette?.shape}`];
}

/** The preset behind an avatar URL, when it is one of ours. */
export function presetFromUserAvatarUrl(
  url?: string,
): UserAvatarPreset | undefined {
  if (!url) {
    return undefined;
  }

  for (const seed of USER_AVATAR_PRESETS) {
    for (const color of USER_AVATAR_COLORS) {
      if (userAvatarUrl({ seed, color: color.id }) === url) {
        return { seed, color: color.id };
      }
    }
  }

  return undefined;
}
