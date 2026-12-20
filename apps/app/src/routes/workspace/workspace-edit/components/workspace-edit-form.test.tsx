import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { WorkSpaceGetResponseDto } from "@repo/client";
import {
  WORKSPACE_AVATAR_PRESETS,
  workspaceAvatarUrl,
} from "@/libs/workspace-avatar";
import type { ReactNode } from "react";
import { FormProvider, type UseFormReturn } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

const mutateAsync = vi.fn().mockResolvedValue({});
const handleSuccess = vi.hoisted(() => vi.fn());

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));

vi.mock("@/hooks/api/workspace", () => ({
  useEditWorkspace: () => ({ mutateAsync, isPending: false }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess }),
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

import { WorkspaceEditForm } from "./workspace-edit-form";

const workspace = {
  name: "Acme",
  slug: "acme",
  avatar: "https://cdn.example/a.png",
} as unknown as WorkSpaceGetResponseDto;

const generatedAvatarWorkspace = {
  name: "Acme",
  slug: "acme",
  avatar: `https://api.dicebear.com/10.x/loops/svg?seed=${WORKSPACE_AVATAR_PRESETS[0]}&scale=1.4`,
} as unknown as WorkSpaceGetResponseDto;

describe("WorkspaceEditForm", () => {
  it("previews the workspace's current avatar", () => {
    render(<WorkspaceEditForm workspace={workspace} />);

    expect(
      screen.getByAltText("workspace.avatar.preview").getAttribute("src"),
    ).toBe("https://cdn.example/a.png");
  });

  it("leaves the avatar alone when nothing was changed", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={workspace} />);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ name: "Acme", slug: "acme" }),
    );
  });

  it("leaves the current generated avatar alone when nothing was changed", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={generatedAvatarWorkspace} />);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    const body = mutateAsync.mock.calls[0][0];
    expect(body.avatarSeed).toBeUndefined();
    expect(body.image).toBeUndefined();
  });

  it("sends an uploaded avatar file", async () => {
    mutateAsync.mockClear();
    const { container } = render(<WorkspaceEditForm workspace={workspace} />);
    const file = new File(["avatar"], "avatar.png", { type: "image/png" });

    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ image: file, avatarSeed: undefined }),
      ),
    );
  });

  it("sends a picked generated avatar", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={workspace} />);
    const user = userEvent.setup();

    await user.click(screen.getAllByLabelText("workspace.avatar.preset")[2]);
    await user.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          avatarSeed: WORKSPACE_AVATAR_PRESETS[2],
          image: undefined,
        }),
      ),
    );
  });
});

describe("WorkspaceEditForm avatar colour", () => {
  const tinted = {
    name: "Acme",
    slug: "acme",
    avatar: workspaceAvatarUrl(WORKSPACE_AVATAR_PRESETS[0], "blue"),
  } as unknown as WorkSpaceGetResponseDto;

  it("sends the seed and colour when only the colour was picked", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={generatedAvatarWorkspace} />);
    const user = userEvent.setup();

    await user.click(screen.getByLabelText("workspace.avatar.colors.green"));
    await user.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          avatarSeed: WORKSPACE_AVATAR_PRESETS[0],
          avatarColor: "green",
        }),
      ),
    );
  });

  it("starts on the current colour and sends nothing when it is unchanged", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={tinted} />);

    expect(
      screen.getByLabelText("workspace.avatar.colors.blue"),
    ).toHaveAttribute("aria-pressed", "true");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    const body = mutateAsync.mock.calls[0][0];
    expect(body.avatarSeed).toBeUndefined();
    expect(body.avatarColor).toBeUndefined();
  });

  it("keeps the colour when another preset is picked", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={tinted} />);
    const user = userEvent.setup();

    await user.click(screen.getAllByLabelText("workspace.avatar.preset")[2]);
    await user.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          avatarSeed: WORKSPACE_AVATAR_PRESETS[2],
          avatarColor: "blue",
        }),
      ),
    );
  });
});

describe("WorkspaceEditForm slugs", () => {
  // Workspaces created before slugs were lowercased carry capitals.
  const legacy = {
    name: "Bep Nha Mo",
    slug: "QA-Bep-Nha-Mo",
  } as unknown as WorkSpaceGetResponseDto;

  it("saves a name change on a workspace whose existing slug has capitals", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={legacy} />);
    const user = userEvent.setup();

    const name = screen.getByDisplayValue("Bep Nha Mo");
    await user.clear(name);
    await user.type(name, "Bep Nha Mo 2");
    await user.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        name: "Bep Nha Mo 2",
        slug: "QA-Bep-Nha-Mo",
      }),
    );
  });

  it("still rejects a changed slug that is not lowercase", async () => {
    mutateAsync.mockClear();
    render(<WorkspaceEditForm workspace={legacy} />);
    const user = userEvent.setup();

    const slug = screen.getByDisplayValue("QA-Bep-Nha-Mo");
    await user.clear(slug);
    await user.type(slug, "New-Slug");
    await user.click(screen.getByRole("button", { name: "actions.save" }));

    // Validation blocks the save (the message itself is i18n, not mocked here).
    await new Promise((r) => setTimeout(r, 100));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("goes to the new URL after the slug changes", async () => {
    handleSuccess.mockClear();
    render(<WorkspaceEditForm workspace={legacy} />);
    const user = userEvent.setup();

    const slug = screen.getByDisplayValue("QA-Bep-Nha-Mo");
    await user.clear(slug);
    await user.type(slug, "bep-nha-mo");
    await user.click(screen.getByRole("button", { name: "actions.save" }));

    await waitFor(() =>
      expect(handleSuccess).toHaveBeenCalledWith(
        "/bep-nha-mo/settings/workspace",
      ),
    );
  });
});
