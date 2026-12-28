import { queryKeysFactory } from "@/libs/query-factory";
import {
  aiProviderAdminControllerCreateV1,
  aiProviderAdminControllerFeaturesV1,
  aiProviderAdminControllerListV1,
  aiProviderAdminControllerModelsV1,
  aiProviderAdminControllerRemoveV1,
  aiProviderAdminControllerUpdateV1,
  type AiProviderCreateRequestDto,
  type AiProviderFeatureListResponseDto,
  type AiProviderFeatureResponseDto,
  type AiProviderListResponseDto,
  type AiProviderModelGroupListResponseDto,
  type AiProviderModelGroupResponseDto,
  type AiProviderResponseDto,
  type AiProviderUpdateRequestDto,
  systemSettingAdminControllerUpdateV1,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type {
  AiProviderCreateRequestDto,
  AiProviderFeatureResponseDto,
  AiProviderModelGroupResponseDto,
  AiProviderListResponseDto,
  AiProviderResponseDto,
  AiProviderUpdateRequestDto,
};

export type AiProviderKind = AiProviderResponseDto["kind"];
export type AiFeatureJob = AiProviderFeatureResponseDto["job"];
/** A feature with a model setting of its own (all but knowledge search). */
export type AiModelJob = Exclude<AiFeatureJob, "KNOWLEDGE_SEARCH">;

export const aiProviderQueryKeys = queryKeysFactory("ai-providers");

/** The server's AI providers and whether the AI can reply (superadmin). */
export const useAiProviders = (options: { enabled?: boolean } = {}) => {
  const query = useQuery({
    queryKey: aiProviderQueryKeys.lists(),
    enabled: options.enabled ?? true,
    queryFn: async () => {
      const response = await aiProviderAdminControllerListV1({
        throwOnError: true,
      });
      return (response.data as A).data as AiProviderListResponseDto;
    },
  });

  return {
    providers: query.data?.providers ?? [],
    ready: query.data?.ready ?? false,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

/** Tests the key against the provider, then saves it. */
export const useCreateAiProvider = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: AiProviderCreateRequestDto) => {
      await aiProviderAdminControllerCreateV1({ body, throwOnError: true });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: aiProviderQueryKeys.all }),
  });
};

/** A new key (or address) for a saved provider, tested before it is kept. */
export const useUpdateAiProvider = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: AiProviderUpdateRequestDto;
    }) => {
      await aiProviderAdminControllerUpdateV1({
        path: { aiProvider: id },
        body,
        throwOnError: true,
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: aiProviderQueryKeys.all }),
  });
};

export const useDeleteAiProvider = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await aiProviderAdminControllerRemoveV1({
        path: { aiProvider: id },
        throwOnError: true,
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: aiProviderQueryKeys.all }),
  });
};

/** How each AI feature runs now: on, on its fallback, or off (superadmin). */
export const useAiFeatures = () => {
  const query = useQuery({
    queryKey: aiProviderQueryKeys.detail("features"),
    queryFn: async () => {
      const response = await aiProviderAdminControllerFeaturesV1({
        throwOnError: true,
      });
      return ((response.data as A).data as AiProviderFeatureListResponseDto)
        .features;
    },
  });

  return {
    features: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

/**
 * The models each provider offers for one job, grouped by provider. Each
 * provider's list is a free call; kept for 5 minutes.
 */
export const useAiJobModels = (job: AiModelJob) => {
  const query = useQuery({
    queryKey: aiProviderQueryKeys.detail("models", job),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const response = await aiProviderAdminControllerModelsV1({
        path: { key: job },
        throwOnError: true,
      });
      return ((response.data as A).data as AiProviderModelGroupListResponseDto)
        .groups;
    },
  });

  return { groups: query.data ?? [], isLoading: query.isLoading };
};

/** Moves one job to another model; the server checks the provider can do it. */
export const useUpdateAiJobModel = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ job, model }: { job: AiModelJob; model: string }) => {
      await systemSettingAdminControllerUpdateV1({
        path: { key: job },
        body: { value: model },
        throwOnError: true,
      });
    },
    // The providers and the features change; each provider's model list does
    // not, so it keeps its 5-minute cache instead of asking every provider again.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: aiProviderQueryKeys.lists(),
        }),
        queryClient.invalidateQueries({
          queryKey: [...aiProviderQueryKeys.details(), "features"],
        }),
      ]),
  });
};
