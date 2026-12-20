import { t } from "i18next";
import { z } from "zod/v4";

/**
 * System-generated workspace avatars, mirroring the API's
 * `HelperAvatarService.generateWorkspaceAvatar` (same DiceBear style and
 * scale). The seed is what the create/edit forms send as `avatarSeed`.
 */
const WORKSPACE_AVATAR_BASE_URL = "https://api.dicebear.com/10.x/loops/svg";

export const WORKSPACE_AVATAR_PRESETS = [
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
 * Background tints for a generated avatar. The ids and hex mirror the API's
 * `HELPER_AVATAR_BACKGROUNDS` (it builds the saved URL); the ids are also the
 * profile avatar palette's.
 */
export const WORKSPACE_AVATAR_COLORS = [
  { id: "grey", background: "e4e4e7" },
  { id: "blue", background: "dbeafe" },
  { id: "red", background: "ffe4e6" },
  { id: "orange", background: "ffedd5" },
  { id: "green", background: "d1fae5" },
  { id: "cyan", background: "cffafe" },
  { id: "purple", background: "ede9fe" },
  { id: "yellow", background: "fef9c3" },
  { id: "pink", background: "fce7f3" },
] as const;

export type WorkspaceAvatarColor =
  (typeof WORKSPACE_AVATAR_COLORS)[number]["id"];

export interface WorkspaceAvatarValue {
  /** Seed of a generated preset the user picked. */
  seed?: string;
  /** Background tint of the generated avatar; none keeps the artwork's own. */
  color?: WorkspaceAvatarColor;
  /** Local blob URL of a freshly uploaded file. */
  previewUrl?: string;
  /** The file to send with the form, when the user uploaded one. */
  file?: File;
}

export function workspaceAvatarUrl(
  seed: string,
  color?: WorkspaceAvatarColor,
): string {
  const url = `${WORKSPACE_AVATAR_BASE_URL}?seed=${encodeURIComponent(seed)}&scale=1.4`;
  const tint = WORKSPACE_AVATAR_COLORS.find((entry) => entry.id === color);

  return tint ? `${url}&backgroundColor=${tint.background}` : url;
}

/**
 * Preset selected until the owner picks another or uploads a file. Derived
 * from the workspace name/slug so a workspace always starts with one.
 */
export function defaultWorkspaceAvatarSeed(nameOrSlug: string): string {
  let hash = 0;

  for (let index = 0; index < nameOrSlug.length; index += 1) {
    hash = (hash * 31 + nameOrSlug.charCodeAt(index)) >>> 0;
  }

  return WORKSPACE_AVATAR_PRESETS[hash % WORKSPACE_AVATAR_PRESETS.length];
}

/** The preset seed and colour behind an avatar URL, when it is one of ours. */
export function workspaceAvatarFromUrl(
  url?: string,
): { seed: string; color?: WorkspaceAvatarColor } | undefined {
  if (!url?.startsWith(WORKSPACE_AVATAR_BASE_URL)) {
    return undefined;
  }

  try {
    const params = new URL(url).searchParams;
    const seed = params.get("seed");

    if (!seed || !WORKSPACE_AVATAR_PRESETS.some((preset) => preset === seed)) {
      return undefined;
    }

    const background = params.get("backgroundColor");

    return {
      seed,
      color: WORKSPACE_AVATAR_COLORS.find(
        (entry) => entry.background === background,
      )?.id,
    };
  } catch {
    return undefined;
  }
}

/** The preset seed behind an avatar URL, when it is one of ours. */
export function presetSeedFromAvatarUrl(url?: string): string | undefined {
  return workspaceAvatarFromUrl(url)?.seed;
}

export function isSystemWorkspaceAvatar(url?: string): boolean {
  return !!url?.startsWith(WORKSPACE_AVATAR_BASE_URL);
}

/**
 * The avatar field on the create and edit forms. The file is the only part
 * that goes to the API as binary; a preset goes as its seed, and leaving the
 * value alone keeps the current avatar.
 */
export const createWorkspaceAvatarSchema = () =>
  z
    .object({
      seed: z.string().optional(),
      color: z
        .enum(WORKSPACE_AVATAR_COLORS.map((entry) => entry.id))
        .optional(),
      previewUrl: z.string().optional(),
      file: z
        .file()
        .mime(["image/jpeg", "image/png", "image/jpg", "image/webp"])
        .max(1024 * 1024 * 5, t("errors.maxFileSize", { maxFileSize: 5 }))
        .optional(),
    })
    .optional();
