import { CheckMini } from "@medusajs/icons";
import { Text, clx } from "@medusajs/ui";
import { FileUpload } from "@repo/ui/common-components";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

export type AvatarPickerPreset = {
  key: string;
  url: string;
  selected: boolean;
  onSelect: () => void;
};

type AvatarPickerProps = {
  /**
   * Where the copy lives: `<prefix>.preview`, `.upload`, `.hint`, `.presets`
   * and `.preset` (with an `index`).
   */
  i18nPrefix: "profile.avatar" | "workspace.avatar";
  /** A person is round, a workspace is a rounded square. */
  shape: "circle" | "square";
  previewUrl?: string;
  /** Shown in the preview while there is no image yet. */
  fallback?: string;
  presets: AvatarPickerPreset[];
  onFileChange: (file: File, url: string) => void;
  hasError?: boolean;
  /** Extra controls under the presets, e.g. the profile's colour palette. */
  children?: ReactNode;
};

/**
 * The avatar field shared by the profile and the workspace: a preview, an
 * upload drop zone and a grid of ready-made avatars. The parent keeps upload
 * and preset exclusive, so only one source is ever sent.
 */
export const AvatarPicker: FC<AvatarPickerProps> = ({
  i18nPrefix,
  shape,
  previewUrl,
  fallback,
  presets,
  onFileChange,
  hasError,
  children,
}) => {
  const { t } = useTranslation();
  const rounded = shape === "circle" ? "rounded-full" : "rounded-lg";

  return (
    <div className="flex flex-col gap-y-4">
      <div className="flex items-center gap-4">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={t(`${i18nPrefix}.preview`)}
            className={clx(
              "size-24 shrink-0 border border-ui-border-base bg-ui-bg-component object-cover",
              rounded,
            )}
          />
        ) : fallback ? (
          <div
            aria-hidden
            className={clx(
              "txt-xlarge-plus flex size-24 shrink-0 items-center justify-center border border-ui-border-base bg-ui-bg-component text-ui-fg-subtle",
              rounded,
            )}
          >
            {fallback}
          </div>
        ) : null}
        <FileUpload
          formats={["image/jpeg", "image/png", "image/jpg", "image/webp"]}
          label={t(`${i18nPrefix}.upload`)}
          hint={t(`${i18nPrefix}.hint`)}
          onUploaded={(files) => {
            if (files[0]) onFileChange(files[0].file, files[0].url);
          }}
          hasError={hasError}
          className="h-24 flex-1"
          multiple={false}
        />
      </div>

      <div className="flex flex-col gap-y-2">
        <Text size="small" className="text-ui-fg-subtle">
          {t(`${i18nPrefix}.presets`)}
        </Text>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {presets.map(({ key, url, selected, onSelect }, index) => (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              aria-label={t(`${i18nPrefix}.preset`, { index: index + 1 })}
              onClick={onSelect}
              className={clx(
                "relative aspect-square border bg-ui-bg-component transition-colors focus-visible:shadow-borders-focus focus-visible:outline-none",
                rounded,
                selected
                  ? "border-ui-border-interactive"
                  : "border-ui-border-base hover:border-ui-border-strong",
              )}
            >
              <img
                src={url}
                alt=""
                className={clx("size-full object-cover", rounded)}
              />
              {selected && (
                <span className="bg-ui-bg-interactive absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full text-ui-fg-on-color">
                  <CheckMini />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {children}
    </div>
  );
};
