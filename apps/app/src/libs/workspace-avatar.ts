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

export interface WorkspaceAvatarValue {
  /** Seed of a generated preset the user picked. */
  seed?: string;
  /** Local blob URL of a freshly uploaded file. */
  previewUrl?: string;
  /** The file to send with the form, when the user uploaded one. */
  file?: File;
}

export function workspaceAvatarUrl(seed: string): string {
  return `${WORKSPACE_AVATAR_BASE_URL}?seed=${encodeURIComponent(seed)}&scale=1.4`;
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

/** The preset seed behind an avatar URL, when it is one of ours. */
export function presetSeedFromAvatarUrl(url?: string): string | undefined {
  if (!url) {
    return undefined;
  }

  try {
    const parsed = new URL(url);

    if (!parsed.pathname.endsWith("/loops/svg")) {
      return undefined;
    }

    const seed = parsed.searchParams.get("seed");

    return seed &&
      WORKSPACE_AVATAR_PRESETS.some((preset) => preset === seed)
      ? seed
      : undefined;
  } catch {
    return undefined;
  }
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
      previewUrl: z.string().optional(),
      file: z
        .file()
        .mime(["image/jpeg", "image/png", "image/jpg", "image/webp"])
        .max(1024 * 1024 * 5, t("errors.maxFileSize", { maxFileSize: 5 }))
        .optional(),
    })
    .optional();
