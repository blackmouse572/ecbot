import { t } from "i18next";
import { z } from "zod/v4";
import { createWorkspaceAvatarSchema } from "@/libs/workspace-avatar";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "./constants";

/**
 * Edit-form schema for one workspace. Its current slug is accepted as-is:
 * workspaces created before slugs were lowercased carry capitals, and a name
 * edit must not be blocked by a slug the owner never touched. A changed slug
 * must be lowercase.
 */
export const createWorkspaceEditSchema = (currentSlug: string) =>
  z.object({
    name: z
      .string()
      .min(1, t("errors.required"))
      .max(255, t("errors.maxLength", { maxLength: 255 })),
    slug: z
      .string()
      .min(1, t("errors.required"))
      .max(
        SLUG_MAX_LENGTH,
        t("errors.maxLength", { maxLength: SLUG_MAX_LENGTH }),
      )
      .refine(
        (slug) => slug === currentSlug || SLUG_PATTERN.test(slug),
        t("errors.slug"),
      ),
    avatar: createWorkspaceAvatarSchema(),
  });

export type WorkspaceEditFormData = z.infer<
  ReturnType<typeof createWorkspaceEditSchema>
>;
