import {
  USER_AVATAR_COLORS,
  USER_AVATAR_PRESETS,
  userAvatarSwatch,
  userAvatarUrl,
  type UserAvatarColor,
  type UserAvatarPreset,
} from "@/libs/user-avatar";
import { CheckMini } from "@medusajs/icons";
import { Text, clx } from "@medusajs/ui";
import { FileUpload } from "@repo/ui/common-components";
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
    <div className="flex flex-col gap-y-4">
      <div className="flex items-center gap-4">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={t("profile.avatar.preview")}
            className="size-24 shrink-0 rounded-full border border-ui-border-base bg-ui-bg-component object-cover"
          />
        ) : (
          <div
            aria-hidden
            className="txt-xlarge-plus flex size-24 shrink-0 items-center justify-center rounded-full border border-ui-border-base bg-ui-bg-component text-ui-fg-subtle"
          >
            {fallback}
          </div>
        )}
        <FileUpload
          formats={["image/jpeg", "image/png", "image/jpg", "image/webp"]}
          label={t("profile.avatar.upload")}
          hint={t("profile.avatar.hint")}
          onUploaded={(files) => {
            if (files[0]) {
              setUploadedUrl(files[0].url);
              onFileChange(files[0].file);
            }
          }}
          hasError={hasError}
          className="h-24 flex-1"
          multiple={false}
        />
      </div>

      <div className="flex flex-col gap-y-2">
        <Text size="small" className="text-ui-fg-subtle">
          {t("profile.avatar.presets")}
        </Text>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {USER_AVATAR_PRESETS.map((seed, index) => {
            const selected = preset?.seed === seed;

            return (
              <button
                key={seed}
                type="button"
                aria-pressed={selected}
                aria-label={t("profile.avatar.preset", { index: index + 1 })}
                onClick={() => onPresetChange({ seed, color })}
                className={clx(
                  "relative aspect-square rounded-full border bg-ui-bg-component transition-colors focus-visible:shadow-borders-focus focus-visible:outline-none",
                  selected
                    ? "border-ui-border-interactive"
                    : "border-ui-border-base hover:border-ui-border-strong",
                )}
              >
                <img
                  src={userAvatarUrl({ seed, color })}
                  alt=""
                  className="size-full rounded-full object-cover"
                />
                {selected && (
                  <span className="bg-ui-bg-interactive absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full text-ui-fg-on-color">
                    <CheckMini />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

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
    </div>
  );
};
