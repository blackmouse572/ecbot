import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrderSettingsCard } from "./order-settings-card";

const state = vi.hoisted(() => ({
  settings: { enabled: true, codePrefix: "DH", nextCode: "DH-0042" },
  canEdit: true,
  update: vi.fn(),
}));

vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ settings: state.settings }),
  useUpdateOrderSettings: () => ({
    mutateAsync: state.update,
    isPending: false,
  }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({ can: () => state.canEdit }),
}));

describe("OrderSettingsCard", () => {
  beforeEach(() => {
    state.settings = { enabled: true, codePrefix: "DH", nextCode: "DH-0042" };
    state.canEdit = true;
    state.update = vi.fn().mockResolvedValue(state.settings);
  });

  it("turns order management off", async () => {
    render(<OrderSettingsCard workspace="lumi" />);

    fireEvent.click(screen.getByRole("switch"));

    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith({ enabled: false }),
    );
  });

  it("saves a new prefix in capitals", async () => {
    render(<OrderSettingsCard workspace="lumi" />);
    const input = screen.getByRole("textbox");

    fireEvent.change(input, { target: { value: "lumi" } });
    expect(input).toHaveAttribute("aria-invalid", "false");

    fireEvent.blur(input);

    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith({ codePrefix: "LUMI" }),
    );
  });

  it("does not save a prefix with accents or too many letters", () => {
    render(<OrderSettingsCard workspace="lumi" />);
    const input = screen.getByRole("textbox");

    fireEvent.change(input, { target: { value: "ĐƠN" } });
    fireEvent.blur(input);

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(state.update).not.toHaveBeenCalled();
  });

  it("hides the prefix while order management is off", () => {
    state.settings = { ...state.settings, enabled: false };
    render(<OrderSettingsCard workspace="lumi" />);

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("lets a member without order rights look but not change", () => {
    state.canEdit = false;
    render(<OrderSettingsCard workspace="lumi" />);

    expect(screen.getByRole("switch")).toBeDisabled();
    expect(screen.getByRole("textbox")).toBeDisabled();
  });
});
