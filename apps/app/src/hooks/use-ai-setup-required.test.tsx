import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const me = { user: undefined as unknown, isLoading: false };
const providers = { ready: false, isLoading: false, isError: false };
const providerOptions = vi.fn();

vi.mock("@/hooks/api/users", () => ({ useMe: () => me }));
vi.mock("@/hooks/api/ai-providers", () => ({
  useAiProviders: (options: unknown) => {
    providerOptions(options);
    return providers;
  },
}));

import { useAiSetupRequired } from "./use-ai-setup-required";

const superAdmin = { role: { type: "SUPER_ADMIN" } };

describe("useAiSetupRequired", () => {
  beforeEach(() => {
    me.user = superAdmin;
    me.isLoading = false;
    Object.assign(providers, {
      ready: false,
      isLoading: false,
      isError: false,
    });
    providerOptions.mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends a super admin of a self-hosted server with no usable AI to the AI step", () => {
    const { result } = renderHook(() => useAiSetupRequired());
    expect(result.current.required).toBe(true);
  });

  it("lets them through once the AI can reply", () => {
    providers.ready = true;
    const { result } = renderHook(() => useAiSetupRequired());
    expect(result.current.required).toBe(false);
  });

  it("never asks other users, and doesn't load the providers for them", () => {
    me.user = { role: { type: "USER" } };
    const { result } = renderHook(() => useAiSetupRequired());
    expect(result.current.required).toBe(false);
    expect(providerOptions).toHaveBeenCalledWith({ enabled: false });
  });

  it("never asks on the hosted (enterprise) edition", () => {
    vi.stubEnv("VITE_ECCHO_EDITION", "enterprise");
    const { result } = renderHook(() => useAiSetupRequired());
    expect(result.current.required).toBe(false);
  });

  it("lets the user through when the check fails", () => {
    providers.isError = true;
    const { result } = renderHook(() => useAiSetupRequired());
    expect(result.current.required).toBe(false);
  });

  it("waits while the user or the providers load", () => {
    providers.isLoading = true;
    const { result } = renderHook(() => useAiSetupRequired());
    expect(result.current).toMatchObject({ isLoading: true, required: false });
  });
});
