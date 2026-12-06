import { createProfile } from "@repo/agent-blueprint";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: { count?: number }) =>
      o?.count !== undefined ? `${key}:${o.count}` : key,
  }),
}));

const template = (slug: string, name: string) => ({
  id: `t-${slug}`,
  slug,
  name,
  description: `${name} when`,
});
const cloneSkill = vi.fn(async (id: string) => ({
  data: { data: { id: `w-${id}` } },
}));
const attachSkillToChatbot = vi.fn(async () => ({}));
let attached: { name: string }[] = [];

vi.mock("@/hooks/api/skills", () => ({
  useListSkills: () => ({
    skills: [
      template("book-appointment", "Book an appointment"),
      template("reschedule-cancel-booking", "Reschedule or cancel a booking"),
      template("talk-to-a-person", "Talk to a person"),
      template("refund-policy", "Refund policy"),
    ],
    isLoading: false,
    isError: false,
  }),
  useChatbotSkills: () => ({
    chatbotSkills: attached,
    isLoading: false,
    isError: false,
  }),
  useCloneSkill: () => ({ cloneSkill }),
  useAttachSkillToChatbot: () => ({ attachSkillToChatbot }),
}));
let installed: { source: Record<string, string> }[] = [];
vi.mock("@/hooks/api/tools", () => ({
  useListTools: () => ({ tools: installed, isLoading: false }),
  useGetToolkitDetail: (_w: string, slug: string) => ({
    toolkit: { name: "Google Calendar", meta: { logo: "" } },
    isLoading: false,
    isError: slug !== "googlecalendar",
  }),
}));

const suggestTools = vi.fn();
vi.mock("@/hooks/api/agent-builder", () => ({
  useSuggestTools: (...args: unknown[]) => {
    suggestTools(...args);
    const enabled = (args[2] as { enabled?: boolean } | undefined)?.enabled;
    return {
      tools: enabled
        ? [{ slug: "googlecalendar", reason: "Xếp lịch hẹn vào lịch của shop" }]
        : [],
      isLoading: false,
    };
  },
}));

import { SkillRecommendations } from "./skill-recommendations";

// A beauty salon books appointments.
const profile = {
  ...createProfile("beauty", "vi"),
  goals: ["book_appointments" as const],
};

const renderList = (
  onDone = vi.fn(),
  shop?: { uses: string; description?: string },
) => {
  render(
    <MemoryRouter>
      <SkillRecommendations
        workspace="ws"
        chatbotId="bot-1"
        profile={profile}
        onDone={onDone}
        skippable
        shop={shop}
      />
    </MemoryRouter>,
  );
  return onDone;
};

describe("SkillRecommendations", () => {
  beforeEach(() => {
    attached = [];
    installed = [];
    cloneSkill.mockClear();
    attachSkillToChatbot.mockClear();
  });

  it("ticks the suggested skills for the agent's jobs", () => {
    renderList();
    expect(
      screen.getAllByRole("checkbox").map((c) => c.getAttribute("data-state")),
    ).toEqual(["checked", "checked", "checked"]);
    expect(screen.getByText("Book an appointment")).toBeInTheDocument();
    expect(screen.queryByText("Refund policy")).not.toBeInTheDocument();
  });

  it("copies and turns on only the ticked skills", async () => {
    const onDone = renderList();
    await userEvent.click(screen.getAllByRole("checkbox")[1]!);
    await userEvent.click(
      screen.getByRole("button", { name: "skillRecommendations.add:2" }),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(2));
    expect(cloneSkill.mock.calls.map((c) => c[0])).toEqual([
      "t-book-appointment",
      "t-talk-to-a-person",
    ]);
    expect(attachSkillToChatbot).toHaveBeenCalledWith({
      skillId: "w-t-book-appointment",
    });
  });

  it("leaves out a skill the agent already has", () => {
    attached = [{ name: "Talk to a person" }];
    renderList();
    expect(screen.queryByText("Talk to a person")).not.toBeInTheDocument();
  });

  it("links a catalog tool to its install page for this agent", () => {
    renderList();
    expect(
      screen.getByRole("link", { name: "skillRecommendations.connect" }),
    ).toHaveAttribute(
      "href",
      "/ws/tools/marketplace/googlecalendar?agent=bot-1",
    );
  });

  it("skips without adding", async () => {
    const onDone = renderList();
    await userEvent.click(screen.getByRole("button", { name: "actions.skip" }));
    expect(onDone).toHaveBeenCalledWith(0);
    expect(cloneSkill).not.toHaveBeenCalled();
  });

  it("keeps going past a skill that fails and stays open when none was added", async () => {
    cloneSkill.mockRejectedValueOnce(new Error("down"));
    const onDone = renderList();
    await userEvent.click(
      screen.getByRole("button", { name: "skillRecommendations.add:3" }),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(2));
    expect(cloneSkill).toHaveBeenCalledTimes(3);

    cloneSkill.mockRejectedValue(new Error("down"));
    const stuck = vi.fn();
    renderList(stuck);
    await userEvent.click(
      screen.getAllByRole("button", { name: "skillRecommendations.add:3" })[1]!,
    );
    await waitFor(() => expect(cloneSkill).toHaveBeenCalledTimes(6));
    expect(stuck).not.toHaveBeenCalled();
    cloneSkill.mockImplementation(async (id: string) => ({
      data: { data: { id: `w-${id}` } },
    }));
  });

  it("leaves out a tool the workspace already connected", () => {
    installed = [{ source: { kind: "COMPOSIO", toolkit: "googlecalendar" } }];
    renderList();
    expect(
      screen.queryByRole("link", { name: "skillRecommendations.connect" }),
    ).not.toBeInTheDocument();
  });

  it("shows the tools the AI picked from what the shop uses, with why", () => {
    renderList(vi.fn(), { uses: "Google Calendar" });
    expect(suggestTools).toHaveBeenCalledWith(
      "ws",
      expect.objectContaining({
        businessType: "beauty",
        uses: "Google Calendar",
      }),
      { enabled: true },
    );
    expect(
      screen.getByText("Xếp lịch hẹn vào lịch của shop"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "skillRecommendations.findMore" }),
    ).toHaveAttribute("href", "/ws/tools/marketplace?agent=bot-1");
  });
});
