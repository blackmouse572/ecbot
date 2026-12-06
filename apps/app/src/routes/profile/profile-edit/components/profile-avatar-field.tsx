import { FileUpload } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { ProfileAvatarValue } from "../schemas";

type ProfileAvatarFieldProps = {
  value?: ProfileAvatarValue;
  onChange: (value: ProfileAvatarValue) => void;
  /** Initial shown in the preview when there is no avatar yet. */
  fallback: string;
  hasError?: boolean;
};

/** The signed-in user's avatar preview and an upload drop zone. */
export const ProfileAvatarField: FC<ProfileAvatarFieldProps> = ({
  value,
  onChange,
  fallback,
  hasError,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-4">
      {value?.previewUrl ? (
        <img
          src={value.previewUrl}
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
            onChange({ file: files[0].file, previewUrl: files[0].url });
          }
        }}
        hasError={hasError}
        className="h-24 flex-1"
        multiple={false}
      />
    </div>
  );
};
