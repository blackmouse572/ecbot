import { t } from "i18next";
import { z } from "zod/v4";

export const profileEditSchema = () =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t("errors.required"))
      .max(100, t("errors.maxLength", { maxLength: 100 })),
    country: z.string().min(1, t("errors.required")),
    // Only a newly uploaded file goes to the API; leaving it alone keeps
    // the current avatar.
    avatar: z
      .object({
        previewUrl: z.string().optional(),
        file: z
          .file()
          .mime(["image/jpeg", "image/png", "image/jpg", "image/webp"])
          .max(1024 * 1024 * 5, t("errors.maxFileSize", { maxFileSize: 5 }))
          .optional(),
      })
      .optional(),
  });

export type ProfileEditFormData = z.infer<ReturnType<typeof profileEditSchema>>;

export type ProfileAvatarValue = ProfileEditFormData["avatar"];
