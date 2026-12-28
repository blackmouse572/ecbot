import { useCreateWorkspace } from "@/hooks/api/workspace";
import { readApiError } from "@/libs/api-error";
import { ROUTES } from "@/routes/constants";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import type { WorkSpaceCreateRequestDto } from "@repo/client";
import { useNavigate } from "react-router-dom";
import { OTHER_BUSINESS_TYPE } from "../constants";
import type { OnboardTeamValues, OnboardWelcomeValues } from "../schemas";
import { suffixedWorkspaceSlug } from "../utils/suffixed-workspace-slug";

const slugOf = (res: unknown) =>
  (res as { data?: { data?: { slug?: string } } })?.data?.data?.slug;

/**
 * Creates the workspace from the sign-up answers, then opens the last sign-up
 * screen (where orders go) on it. The business type is saved on the
 * workspace, so the dashboard's "Tạo agent" step can start the builder on its
 * template later.
 */
export function useOpenNewWorkspace() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { mutateAsync: createWorkspace } = useCreateWorkspace();

  // The name's address may be taken by another workspace: try once more with
  // a short random suffix rather than asking the owner to pick one.
  const create = async (body: WorkSpaceCreateRequestDto) => {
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
      const businessType =
        type && type !== OTHER_BUSINESS_TYPE
          ? (type as WorkSpaceCreateRequestDto["businessType"])
          : undefined;
      const slug = await create({ name, businessType, ...answers });
      if (!slug) throw new Error("missing workspace slug");
      const params = new URLSearchParams({ workspace: slug });
      navigate(`/${ROUTES.Onboard}/${ROUTES.OnboardOrders}?${params}`);
    } catch (e) {
      toast.error(readApiError(e).message ?? t("onboard.create.toast.error"));
    }
  };
}
