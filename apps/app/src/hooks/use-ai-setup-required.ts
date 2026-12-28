import { useAiProviders } from "@/hooks/api/ai-providers";
import { useMe } from "@/hooks/api/users";

/**
 * Whether the signed-in user must add an AI provider before anything else:
 * the super admin of a self-hosted (open edition) server whose AI can't
 * reply yet. Hosted servers keep their providers in the admin app. A failed
 * check lets the user through rather than locking them out.
 */
export const useAiSetupRequired = () => {
  const { user, isLoading: userLoading } = useMe();
  const enabled =
    import.meta.env.VITE_ECCHO_EDITION !== "enterprise" &&
    user?.role.type === "SUPER_ADMIN";
  const providers = useAiProviders({ enabled });

  return {
    isLoading: userLoading || (enabled && providers.isLoading),
    required:
      enabled && !providers.isLoading && !providers.isError && !providers.ready,
    /** False for anyone who never sees the AI step. */
    applies: enabled,
  };
};
