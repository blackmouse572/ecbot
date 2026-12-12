import { useCreateWorkspace } from "@/hooks/api/workspace";
import { readApiError } from "@/libs/api-error";
import { ROUTES } from "@/routes/constants";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { OTHER_BUSINESS_TYPE } from "../constants";
import type { OnboardTeamValues, OnboardWelcomeValues } from "../schemas";
import { suffixedWorkspaceSlug } from "../utils/suffixed-workspace-slug";

const slugOf = (res: unknown) =>
  (res as { data?: { data?: { slug?: string } } })?.data?.data?.slug;

/**
 * Creates the workspace from the sign-up answers and opens the agent builder
 * on it, with the shop name filled in and the business type as its template.
 */
export function useOpenNewWorkspace() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { mutateAsync: createWorkspace } = useCreateWorkspace();

  // The name's address may be taken by another workspace: try once more with
  // a short random suffix rather than asking the owner to pick one.
  const create = async (body: { name: string } & Partial<OnboardTeamValues>) => {
    try {
      return slugOf(await createWorkspace(body));
    } catch (e) {
      if ((e as { status?: number })?.status !== 409) throw e;
      return slugOf(
        await createWorkspace({
          ...body,
          slug: suffixedWorkspaceSlug(body.name),
        }),
      );
    }
  };

  return async (
    { name, type }: OnboardWelcomeValues,
    answers: Partial<OnboardTeamValues> = {},
  ) => {
    try {
      const slug = await create({ name, ...answers });
      if (!slug) throw new Error("missing workspace slug");
      const params = new URLSearchParams();
      if (type && type !== OTHER_BUSINESS_TYPE) params.set("template", type);
      params.set("businessName", name);
      navigate(`/${slug}/${ROUTES.Chatbot}/create?${params}`);
    } catch (e) {
      toast.error(readApiError(e).message ?? t("onboard.create.toast.error"));
    }
  };
}
