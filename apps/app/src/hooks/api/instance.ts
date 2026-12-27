import { queryKeysFactory } from "@/libs/query-factory";
import {
  instanceAdminControllerGetV1,
  instanceAdminControllerUpdateSignUpV1,
  instancePublicControllerGetV1,
  instancePublicControllerSetupV1,
  type InstanceAdminResponseDto,
  type InstanceResponseDto,
  type InstanceSetupRequestDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type {
  InstanceAdminResponseDto,
  InstanceResponseDto,
  InstanceSetupRequestDto,
};

export const instanceQueryKeys = queryKeysFactory("instance");

/** What every server had before /instance: sign-up open, email on. */
const INSTANCE_FALLBACK: InstanceResponseDto = {
  setupRequired: false,
  signUpOpen: true,
  emailEnabled: true,
};

/**
 * This server's public state, for the sign-in and setup pages. Reads as
 * today's behaviour until the API answers or when it fails, so a slow or
 * old API never hides sign-up or the reset link.
 */
export const useInstance = () => {
  const query = useQuery({
    queryKey: instanceQueryKeys.detail("public"),
    staleTime: 60_000,
    queryFn: async () => {
      const response = await instancePublicControllerGetV1({
        throwOnError: true,
      });
      return (response.data as A).data as InstanceResponseDto;
    },
  });

  return {
    instance: query.data ?? INSTANCE_FALLBACK,
    isLoading: query.isLoading,
  };
};

export const useInstanceSetup = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: InstanceSetupRequestDto) => {
      await instancePublicControllerSetupV1({ body, throwOnError: true });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: instanceQueryKeys.all }),
  });
};

/** Settings › Máy chủ này (superadmin). */
export const useInstanceAdmin = () => {
  const query = useQuery({
    queryKey: instanceQueryKeys.detail("admin"),
    queryFn: async () => {
      const response = await instanceAdminControllerGetV1({
        throwOnError: true,
      });
      return (response.data as A).data as InstanceAdminResponseDto;
    },
  });

  return {
    instance: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

export const useUpdateInstanceSignUp = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (open: boolean) => {
      const response = await instanceAdminControllerUpdateSignUpV1({
        body: { open },
        throwOnError: true,
      });
      return (response.data as A).data as InstanceAdminResponseDto;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(instanceQueryKeys.detail("admin"), data);
      void queryClient.invalidateQueries({
        queryKey: instanceQueryKeys.detail("public"),
      });
    },
  });
};
