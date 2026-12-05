import { CheckMini } from "@medusajs/icons";
import { Text, clx } from "@medusajs/ui";
import { FileUpload } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";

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
 * Workspace avatar field: the current avatar (or the generated default), an
 * upload drop zone, and the generated presets. Selecting a preset or uploading
 * replaces the other, so only one source is ever sent.
 */
export const WorkspaceAvatarPicker = ({
  value,
  onChange,
  defaultSeed,
  hasError,
}: WorkspaceAvatarPickerProps) => {
  const { t } = useTranslation();

  const activeSeed = value?.seed ?? (value?.file ? undefined : defaultSeed);

  const preview =
    value?.previewUrl ??
    (activeSeed ? workspaceAvatarUrl(activeSeed) : undefined);

  return (
    <div className="flex flex-col gap-y-4">
      <div className="flex gap-4">
        {preview && (
          <img
            src={preview}
            alt={t("workspace.avatar.preview")}
            className="size-32 shrink-0 rounded-lg border border-ui-border-base bg-ui-bg-component object-cover"
          />
        )}
        <FileUpload
          formats={["image/jpeg", "image/png", "image/jpg", "image/webp"]}
          label={t("workspace.avatar.upload")}
          hint={t("workspace.avatar.hint")}
          onUploaded={(files) => {
            if (files[0]) {
              onChange({ file: files[0].file, previewUrl: files[0].url });
            }
          }}
          hasError={hasError}
          className={preview ? "h-32 flex-1" : "h-32"}
          multiple={false}
        />
      </div>

      <div className="flex flex-col gap-y-2">
        <Text size="small" className="text-ui-fg-subtle">
          {t("workspace.avatar.presets")}
        </Text>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {WORKSPACE_AVATAR_PRESETS.map((seed, index) => {
            const selected =
              value?.seed === seed ||
              (!value?.seed && !value?.file && defaultSeed === seed);

            return (
              <button
                key={seed}
                type="button"
                aria-pressed={selected}
                aria-label={t("workspace.avatar.preset", {
                  index: index + 1,
                })}
                onClick={() => onChange({ seed })}
                className={clx(
                  "relative aspect-square overflow-hidden rounded-lg border bg-ui-bg-component transition-colors focus-visible:shadow-borders-focus focus-visible:outline-none",
                  selected
                    ? "border-ui-border-interactive"
                    : "border-ui-border-base hover:border-ui-border-strong",
                )}
              >
                <img
                  src={workspaceAvatarUrl(seed)}
                  alt=""
                  className="size-full object-cover"
                />
                {selected && (
                  <span className="bg-ui-bg-interactive absolute right-1 top-1 flex size-4 items-center justify-center rounded-full text-ui-fg-on-color">
                    <CheckMini />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
