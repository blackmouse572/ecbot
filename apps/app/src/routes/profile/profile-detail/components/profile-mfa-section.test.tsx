import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { startSetup, enable, disable, regenerate } = vi.hoisted(() => ({
  startSetup: vi.fn(),
  enable: vi.fn(),
  disable: vi.fn(),
  regenerate: vi.fn(),
}));

const pending = vi.hoisted(() => ({
  setup: false,
  enable: false,
  disable: false,
  regenerate: false,
}));

vi.mock("@/hooks/api/mfa", () => ({
  useMfaSetup: () => ({ mutateAsync: startSetup, isPending: pending.setup }),
  useMfaEnable: () => ({ mutateAsync: enable, isPending: pending.enable }),
  useMfaDisable: () => ({ mutateAsync: disable, isPending: pending.disable }),
  useMfaRegenerateRecoveryCodes: () => ({
    mutateAsync: regenerate,
    isPending: pending.regenerate,
  }),
}));

import { ProfileMfaSection } from "./profile-mfa-section";

const user = (mfaEnabled: boolean) => ({ mfaEnabled }) as never;

// The copy buttons show a tooltip.
const renderSection = (mfaEnabled: boolean) =>
  render(
    <TooltipProvider>
      <ProfileMfaSection user={user(mfaEnabled)} />
    </TooltipProvider>,
  );

const typePassword = (value: string) =>
  fireEvent.change(screen.getByLabelText("Current password"), {
    target: { value },
  });

describe("ProfileMfaSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(pending, {
      setup: false,
      enable: false,
      disable: false,
      regenerate: false,
    });
  });

  // Cancelling mid-request would let it finish anyway: an enable would go
  // through with its recovery codes never shown.
  it.each(["setup", "enable", "disable", "regenerate"] as const)(
    "keeps the switch still while the %s request runs",
    (request) => {
      pending[request] = true;
      renderSection(request === "disable" || request === "regenerate");

      expect(
        screen
          .getByRole("switch", { name: "Two-step verification" })
          .hasAttribute("disabled"),
      ).toBe(true);
    },
  );

  it("asks for the password before setup, then shows a QR code and the setup key", async () => {
    startSetup.mockResolvedValue({
      secret: "FAKEKEY",
      otpauthUri: "otpauth://totp/Eccho:a?secret=FAKEKEY",
    });
    renderSection(false);

    // A switch, not a status badge plus a Turn on button (10h).
    expect(screen.queryByText("Off")).toBeNull();
    fireEvent.click(
      screen.getByRole("switch", { name: "Two-step verification" }),
    );
    typePassword("pass");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(startSetup).toHaveBeenCalledWith("pass"));
    expect(
      await screen.findByRole("img", {
        name: "QR code for your authenticator app",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("FAKEKEY")).toBeInTheDocument();
  });

  it("creates new recovery codes with the password and a code, then shows them", async () => {
    regenerate.mockResolvedValue({ recoveryCodes: ["aaaa-bbbb-cccc-dddd"] });
    renderSection(true);

    fireEvent.click(screen.getByRole("button", { name: "New recovery codes" }));
    typePassword("pass");
    fireEvent.change(screen.getByLabelText("Authenticator or recovery code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create codes" }));

    await waitFor(() =>
      expect(regenerate).toHaveBeenCalledWith({
        password: "pass",
        code: "123456",
      }),
    );
    expect(await screen.findByText("aaaa-bbbb-cccc-dddd")).toBeInTheDocument();
  });

  it("asks for the password and a code when the switch is turned off", async () => {
    disable.mockResolvedValue({});
    renderSection(true);

    const toggle = screen.getByRole("switch", {
      name: "Two-step verification",
    });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    typePassword("pass");
    fireEvent.change(screen.getByLabelText("Authenticator or recovery code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Turn off" }));

    await waitFor(() =>
      expect(disable).toHaveBeenCalledWith({
        password: "pass",
        code: "123456",
      }),
    );
  });
});
