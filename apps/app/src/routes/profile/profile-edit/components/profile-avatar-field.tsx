import {
  USER_AVATAR_COLORS,
  USER_AVATAR_PRESETS,
  userAvatarSwatch,
  userAvatarUrl,
  type UserAvatarColor,
  type UserAvatarPreset,
} from "@/libs/user-avatar";
import { AvatarColorPalette, AvatarPicker } from "@/components/avatar-picker";
import { useState, type FC } from "react";

type ProfileAvatarFieldProps = {
  /** The avatar the user has now, shown until they pick something else. */
  currentUrl?: string;
  /** The picked preset face and colour, if any. */
  preset?: UserAvatarPreset;
  onPresetChange: (preset: UserAvatarPreset) => void;
  onFileChange: (file: File) => void;
  /** Initial shown in the preview when there is no avatar yet. */
  fallback: string;
  hasError?: boolean;
};

/**
 * The signed-in user's avatar: a preview, an upload drop zone, the preset
 * faces and a colour palette for them. The parent keeps upload and preset
 * exclusive, so only one source is ever sent.
 */
export const ProfileAvatarField: FC<ProfileAvatarFieldProps> = ({
  currentUrl,
  preset,
  onPresetChange,
  onFileChange,
  fallback,
  hasError,
}) => {
  const [uploadedUrl, setUploadedUrl] = useState(currentUrl);
  const [color, setColor] = useState<UserAvatarColor>(preset?.color ?? "grey");

  const previewUrl = preset ? userAvatarUrl(preset) : uploadedUrl;

  return (
    <AvatarPicker
      i18nPrefix="profile.avatar"
      shape="circle"
      previewUrl={previewUrl}
      fallback={fallback}
      onFileChange={(file, url) => {
        setUploadedUrl(url);
        onFileChange(file);
      }}
      hasError={hasError}
      presets={USER_AVATAR_PRESETS.map((seed) => ({
        key: seed,
        url: userAvatarUrl({ seed, color }),
        selected: preset?.seed === seed,
        onSelect: () => onPresetChange({ seed, color }),
      }))}
    >
      <AvatarColorPalette
        i18nPrefix="profile.avatar"
        colors={USER_AVATAR_COLORS.map(({ id }) => {
          const [background, face] = userAvatarSwatch(id);

          return {
            id,
            background: `linear-gradient(135deg, ${background} 50%, ${face} 50%)`,
          };
        })}
        value={color}
        onSelect={(id) => {
          const next = id as UserAvatarColor;

          setColor(next);
          if (preset) onPresetChange({ seed: preset.seed, color: next });
        }}
      />
    </AvatarPicker>
  );
};
