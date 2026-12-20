import { AvatarPicker } from "@/components/avatar-picker";
import {
  WORKSPACE_AVATAR_PRESETS,
  workspaceAvatarUrl,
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
 * generated presets. Selecting a preset or uploading replaces the other, so
 * only one source is ever sent.
 */
export const WorkspaceAvatarPicker = ({
  value,
  onChange,
  defaultSeed,
  hasError,
}: WorkspaceAvatarPickerProps) => {
  const activeSeed = value?.seed ?? (value?.file ? undefined : defaultSeed);

  const previewUrl =
    value?.previewUrl ??
    (activeSeed ? workspaceAvatarUrl(activeSeed) : undefined);

  return (
    <AvatarPicker
      i18nPrefix="workspace.avatar"
      shape="square"
      previewUrl={previewUrl}
      onFileChange={(file, url) => onChange({ file, previewUrl: url })}
      hasError={hasError}
      presets={WORKSPACE_AVATAR_PRESETS.map((seed) => ({
        key: seed,
        url: workspaceAvatarUrl(seed),
        selected:
          value?.seed === seed ||
          (!value?.seed && !value?.file && defaultSeed === seed),
        onSelect: () => onChange({ seed }),
      }))}
    />
  );
};
