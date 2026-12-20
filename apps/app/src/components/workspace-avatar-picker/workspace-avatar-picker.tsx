import { AvatarColorPalette, AvatarPicker } from "@/components/avatar-picker";
import {
  WORKSPACE_AVATAR_COLORS,
  WORKSPACE_AVATAR_PRESETS,
  workspaceAvatarUrl,
  type WorkspaceAvatarColor,
  type WorkspaceAvatarValue,
} from "@/libs/workspace-avatar";

interface WorkspaceAvatarPickerProps {
  value?: WorkspaceAvatarValue;
  onChange: (value: WorkspaceAvatarValue) => void;
  /** Preset selected until the owner picks another or uploads one. */
  defaultSeed?: string;
  hasError?: boolean;
}

/**
 * Workspace avatar field: the profile's avatar picker with the workspace's
 * generated presets and a background colour. Selecting a preset or uploading
 * replaces the other, so only one source is ever sent.
 */
export const WorkspaceAvatarPicker = ({
  value,
  onChange,
  defaultSeed,
  hasError,
}: WorkspaceAvatarPickerProps) => {
  const activeSeed = value?.seed ?? (value?.file ? undefined : defaultSeed);
  const color = value?.color;

  const previewUrl =
    value?.previewUrl ??
    (activeSeed ? workspaceAvatarUrl(activeSeed, color) : undefined);

  return (
    <AvatarPicker
      i18nPrefix="workspace.avatar"
      shape="square"
      previewUrl={previewUrl}
      onFileChange={(file, url) => onChange({ file, previewUrl: url, color })}
      hasError={hasError}
      presets={WORKSPACE_AVATAR_PRESETS.map((seed) => ({
        key: seed,
        url: workspaceAvatarUrl(seed, color),
        selected:
          value?.seed === seed ||
          (!value?.seed && !value?.file && defaultSeed === seed),
        onSelect: () => onChange({ seed, color }),
      }))}
    >
      <AvatarColorPalette
        i18nPrefix="workspace.avatar"
        colors={WORKSPACE_AVATAR_COLORS.map(({ id, background }) => ({
          id,
          background: `#${background}`,
        }))}
        value={color}
        onSelect={(id) => {
          // Keep whatever is picked (preset, upload, custom avatar). With
          // none, the form's default preset stays free to follow the name.
          onChange({ ...value, color: id as WorkspaceAvatarColor });
        }}
      />
    </AvatarPicker>
  );
};
