import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Body = {
  name: string;
  slug?: string;
  businessType?: string;
  teamSize?: string;
  acquisitionSource?: string;
};

const state = vi.hoisted(() => ({
  bodies: [] as Body[],
  create: (async () => ({})) as (body: Body) => Promise<unknown>,
  navigated: [] as string[],
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));

vi.mock("@/hooks/api/workspace", () => ({
  useCreateWorkspace: () => ({
    mutateAsync: (body: Body) => {
      state.bodies.push(body);
      return state.create(body);
    },
  }),
}));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return { ...actual, toast };
});
vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return {
    ...actual,
    useNavigate: () => (to: string) => state.navigated.push(to),
  };
});

import { OnboardTeamForm } from "./onboard-team-form";

const created = (slug: string) => async () => ({ data: { data: { slug } } });

const renderForm = (
  shop = { name: "Tiệm bánh Mây", type: "restaurant" },
  onStart = vi.fn(),
) => {
  render(
    <MemoryRouter>
      <OnboardTeamForm shop={shop} onStart={onStart} />
    </MemoryRouter>,
  );
  return onStart;
};

const enter = () =>
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

describe("OnboardTeamForm", () => {
  beforeEach(() => {
    state.bodies = [];
    state.navigated = [];
    state.create = created("tiem-banh-may");
    toast.error.mockReset();
  });

  it("saves the answers and the shop's type on the new workspace, then asks where orders go", async () => {
    const onStart = renderForm();

    fireEvent.click(screen.getByRole("radio", { name: "2 to 5 people" }));
    fireEvent.click(screen.getByRole("radio", { name: "A friend" }));
    enter();

    await waitFor(() =>
      expect(state.navigated).toEqual([
        "/onboard/orders?workspace=tiem-banh-may",
      ]),
    );
    expect(state.bodies).toEqual([
      {
        name: "Tiệm bánh Mây",
        businessType: "restaurant",
        teamSize: "TWO_TO_FIVE",
        acquisitionSource: "FRIEND",
      },
    ]);
    expect(onStart).toHaveBeenCalled();
  });

  it("lets the owner leave out where they heard about Ecbot", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("radio", { name: "Just me" }));
    enter();

    await waitFor(() => expect(state.navigated).toHaveLength(1));
    expect(state.bodies[0].teamSize).toBe("SOLO");
    expect(state.bodies[0].acquisitionSource).toBeUndefined();
  });

  it("asks for the team size before creating anything", async () => {
    renderForm();

    enter();

    expect(
      await screen.findByText("Pick one to continue, or press Skip."),
    ).toBeInTheDocument();
    expect(state.bodies).toEqual([]);
  });

  it("creates the workspace without answers when the owner skips", async () => {
    state.create = created("kunmart");
    renderForm({ name: "Kunmart", type: "other" });

    fireEvent.click(screen.getByRole("radio", { name: "6 to 20 people" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));

    await waitFor(() =>
      expect(state.navigated).toEqual(["/onboard/orders?workspace=kunmart"]),
    );
    expect(state.bodies).toEqual([
      { name: "Kunmart", businessType: undefined },
    ]);
  });

  it("retries with a suffixed address when the name's address is taken", async () => {
    state.create = async (body) => {
      if (!body.slug) throw { status: 409 };
      return { data: { data: { slug: body.slug } } };
    };
    renderForm({ name: "Kunmart", type: "" });

    fireEvent.click(screen.getByRole("radio", { name: "Just me" }));
    enter();

    await waitFor(() => expect(state.navigated).toHaveLength(1));
    expect(state.bodies[1]).toMatchObject({
      name: "Kunmart",
      teamSize: "SOLO",
    });
    expect(state.bodies[1].slug).toMatch(/^kunmart-[a-z0-9]{4}$/);
    expect(state.navigated[0]).toMatch(
      /^\/onboard\/orders\?workspace=kunmart-[a-z0-9]{4}$/,
    );
  });

  it("says what failed and stays on the screen when the workspace can't be made", async () => {
    state.create = async () => {
      throw new Error("boom");
    };
    renderForm();

    fireEvent.click(screen.getByRole("radio", { name: "Just me" }));
    enter();

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(state.navigated).toEqual([]);
  });

  it("shows it is the second of three sign-up screens", () => {
    renderForm();

    expect(
      screen.getByRole("img", { name: "Step 2 of 3" }),
    ).toBeInTheDocument();
  });
});
