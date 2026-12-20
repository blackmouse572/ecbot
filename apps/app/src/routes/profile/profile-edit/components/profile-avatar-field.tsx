import {
  USER_AVATAR_COLORS,
  USER_AVATAR_PRESETS,
  userAvatarSwatch,
  userAvatarUrl,
  type UserAvatarColor,
  type UserAvatarPreset,
} from "@/libs/user-avatar";
import { AvatarPicker } from "@/components/avatar-picker";
import { Text, clx } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";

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
  const { t } = useTranslation();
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
      <div className="flex flex-col gap-y-2">
        <Text size="small" className="text-ui-fg-subtle">
          {t("profile.avatar.color")}
        </Text>
        <div className="flex flex-wrap gap-2">
          {USER_AVATAR_COLORS.map(({ id }) => {
            const [background, face] = userAvatarSwatch(id);

            return (
              <button
                key={id}
                type="button"
                aria-pressed={color === id}
                aria-label={t(`profile.avatar.colors.${id}`)}
                onClick={() => {
                  setColor(id);
                  if (preset) {
                    onPresetChange({ seed: preset.seed, color: id });
                  }
                }}
                style={{
                  background: `linear-gradient(135deg, ${background} 50%, ${face} 50%)`,
                }}
                className={clx(
                  "size-7 rounded-full border border-ui-border-base transition-shadow focus-visible:outline-none focus-visible:shadow-borders-focus",
                  color === id && "shadow-borders-interactive-with-focus",
                )}
              />
            );
          })}
        </div>
      </div>
    </AvatarPicker>
  );
};
