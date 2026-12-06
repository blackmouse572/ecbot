import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UserProfileResponseDto } from "@repo/client";
import type { ReactNode } from "react";
import { FormProvider, type UseFormReturn } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

const mutateAsync = vi.fn().mockResolvedValue({});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

vi.mock("@/hooks/api", () => ({
  useAllCountriesShare: () => ({ countries: [{ id: "vn", name: "Vietnam" }] }),
  useUpdateProfile: () => ({ mutateAsync, isPending: false }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess: vi.fn() }),
    RouteDrawer: Object.assign(Pass, {
      Form: ({
        form,
        children,
      }: {
        form: UseFormReturn;
        children: ReactNode;
      }) => <FormProvider {...form}>{children}</FormProvider>,
      Body: Pass,
      Footer: Pass,
      Close: Pass,
    }),
  };
});

import { ProfileEditForm } from "./profile-edit-form";

const user = {
  name: "jaden",
  country: { id: "vn", name: "Vietnam" },
  avatar: "https://cdn.example/me.png",
} as unknown as UserProfileResponseDto;

describe("ProfileEditForm avatar", () => {
  it("previews the current avatar", () => {
    render(<ProfileEditForm user={user} />);

    expect(
      screen.getByAltText("profile.avatar.preview").getAttribute("src"),
    ).toBe("https://cdn.example/me.png");
  });

  it("sends no image when the avatar was not changed", async () => {
    mutateAsync.mockClear();
    render(<ProfileEditForm user={user} />);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "jaden",
        country: "vn",
      }),
    );
  });

  it("sends an uploaded avatar file", async () => {
    mutateAsync.mockClear();
    const { container } = render(<ProfileEditForm user={user} />);
    const file = new File(["avatar"], "me.png", { type: "image/png" });

    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "jaden",
        country: "vn",
        image: file,
      }),
    );
  });

  it("explains why an oversized avatar is refused", async () => {
    mutateAsync.mockClear();
    const { container } = render(<ProfileEditForm user={user} />);
    const file = new File([new Uint8Array(6 * 1024 * 1024)], "big.png", {
      type: "image/png",
    });

    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    // The schema's message comes from the real i18n setup, so look for the
    // field's error slot rather than a fixed string.
    await waitFor(() =>
      expect(
        container.querySelector('[id$="-form-item-message"]')?.textContent,
      ).toMatch(/5/),
    );
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("sends a picked preset face as its avatar URL", async () => {
    mutateAsync.mockClear();
    render(<ProfileEditForm user={user} />);
    const u = userEvent.setup();

    await u.click(screen.getAllByLabelText("profile.avatar.preset")[1]);
    await u.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "jaden",
        country: "vn",
        avatar:
          "https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=343437,5e5e62,8c8c90,b6b6b9&shapeColor=c4c4c8,9a9a9e,6e6e72",
      }),
    );
  });

  it("recolours the picked face", async () => {
    mutateAsync.mockClear();
    render(<ProfileEditForm user={user} />);
    const u = userEvent.setup();

    await u.click(screen.getAllByLabelText("profile.avatar.preset")[1]);
    await u.click(screen.getByLabelText("profile.avatar.colors.blue"));
    await u.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          avatar:
            "https://api.dicebear.com/10.x/thumbs/svg?seed=coral&backgroundColor=dbeafe&shapeColor=1d4ed8",
        }),
      ),
    );
  });

  it("starts from the user's current preset and leaves it alone", async () => {
    mutateAsync.mockClear();
    render(
      <ProfileEditForm
        user={
          {
            ...user,
            avatar:
              "https://api.dicebear.com/10.x/thumbs/svg?seed=fern&backgroundColor=d1fae5&shapeColor=047857",
          } as unknown as UserProfileResponseDto
        }
      />,
    );

    expect(
      screen.getAllByLabelText("profile.avatar.preset")[3],
    ).toHaveAttribute("aria-pressed", "true");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "jaden",
        country: "vn",
      }),
    );
  });

  it("an upload replaces a picked preset", async () => {
    mutateAsync.mockClear();
    const { container } = render(<ProfileEditForm user={user} />);
    const u = userEvent.setup();
    const file = new File(["avatar"], "me.png", { type: "image/png" });

    await u.click(screen.getAllByLabelText("profile.avatar.preset")[1]);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await u.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "jaden",
        country: "vn",
        image: file,
      }),
    );
  });
});
