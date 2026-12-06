import { t } from "i18next";
import { z } from "zod/v4";
import { USER_AVATAR_COLORS, type UserAvatarColor } from "@/libs/user-avatar";

export const profileEditSchema = () =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t("errors.required"))
      .max(100, t("errors.maxLength", { maxLength: 100 })),
    country: z.string().min(1, t("errors.required")),
    // Only a newly uploaded file goes to the API; leaving it empty keeps
    // the current avatar. A plain file field so its error shows under it.
    avatar: z
      .file()
      .mime(["image/jpeg", "image/png", "image/jpg", "image/webp"])
      .max(1024 * 1024 * 5, t("errors.maxFileSize", { maxFileSize: 5 }))
      .optional(),
    // A picked preset face and colour; sent as its URL when it changed.
    preset: z
      .object({
        seed: z.string(),
        color: z.custom<UserAvatarColor>((value) =>
          USER_AVATAR_COLORS.some((color) => color.id === value),
        ),
      })
      .optional(),
  });

export type ProfileEditFormData = z.infer<ReturnType<typeof profileEditSchema>>;
