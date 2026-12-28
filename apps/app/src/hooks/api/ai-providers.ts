import { queryKeysFactory } from "@/libs/query-factory";
import {
  aiProviderAdminControllerCreateV1,
  aiProviderAdminControllerListV1,
  aiProviderAdminControllerRemoveV1,
  aiProviderAdminControllerUpdateV1,
  type AiProviderCreateRequestDto,
  type AiProviderListResponseDto,
  type AiProviderResponseDto,
  type AiProviderUpdateRequestDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type {
  AiProviderCreateRequestDto,
  AiProviderListResponseDto,
  AiProviderResponseDto,
  AiProviderUpdateRequestDto,
};

export type AiProviderKind = AiProviderResponseDto["kind"];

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
