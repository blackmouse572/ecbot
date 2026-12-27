import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@repo/client", () => ({
  instancePublicControllerSetupV1: vi.fn(async () => ({})),
  instancePublicControllerGetV1: vi.fn(),
  instanceAdminControllerGetV1: vi.fn(),
  instanceAdminControllerUpdateSignUpV1: vi.fn(),
}));

import { instanceQueryKeys, useInstanceSetup } from "./instance";

describe("useInstanceSetup", () => {
  it("marks setup done in the cache at once, so sign-in never bounces back to /setup", async () => {
    const client = new QueryClient();
    const key = instanceQueryKeys.detail("public");
    client.setQueryData(key, {
      setupRequired: true,
      signUpOpen: true,
      emailEnabled: false,
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useInstanceSetup(), { wrapper });

    await act(() =>
      result.current.mutateAsync({
        name: "Lan",
        email: "lan@example.vn",
        password: "Abcdef12",
        signUpOpen: true,
      }),
    );

    expect(client.getQueryData(key)).toEqual({
      setupRequired: false,
      signUpOpen: true,
      emailEnabled: false,
    });
  });
});
