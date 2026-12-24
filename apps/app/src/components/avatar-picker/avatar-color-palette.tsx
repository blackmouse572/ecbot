import { Text, clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type AvatarColorPaletteProps = {
  /** Where the copy lives: `<prefix>.color` and `<prefix>.colors.<id>`. */
  i18nPrefix: "profile.avatar" | "workspace.avatar";
  /** Each colour's id and the CSS `background` of its swatch. */
  colors: { id: string; background: string }[];
  /** The picked colour's id, if any. */
  value?: string;
  onSelect: (id: string) => void;
};

/** The colour row under an avatar's presets, shared by the profile and the workspace. */
export const AvatarColorPalette: FC<AvatarColorPaletteProps> = ({
  i18nPrefix,
  colors,
  value,
  onSelect,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" className="text-ui-fg-subtle">
        {t(`${i18nPrefix}.color`)}
      </Text>
      <div className="flex flex-wrap gap-2">
        {colors.map(({ id, background }) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            aria-label={t(`${i18nPrefix}.colors.${id}`)}
            onClick={() => onSelect(id)}
            style={{ background }}
            className={clx(
              "size-7 rounded-full border border-ui-border-base transition-shadow focus-visible:outline-none focus-visible:shadow-borders-focus",
              value === id && "shadow-borders-interactive-with-focus",
            )}
          />
        ))}
      </div>
    </div>
  );
};
