import { FileUpload } from "@repo/ui/common-components";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";

type ProfileAvatarFieldProps = {
  /** The avatar the user has now, shown until they pick a file. */
  currentUrl?: string;
  onChange: (file: File) => void;
  /** Initial shown in the preview when there is no avatar yet. */
  fallback: string;
  hasError?: boolean;
};

/** The signed-in user's avatar preview and an upload drop zone. */
export const ProfileAvatarField: FC<ProfileAvatarFieldProps> = ({
  currentUrl,
  onChange,
  fallback,
  hasError,
}) => {
  const { t } = useTranslation();
  const [previewUrl, setPreviewUrl] = useState(currentUrl);

  return (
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
            setPreviewUrl(files[0].url);
            onChange(files[0].file);
          }
        }}
        hasError={hasError}
        className="h-24 flex-1"
        multiple={false}
      />
    </div>
  );
};
