import { createProfile } from "@repo/agent-blueprint";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialBuilderState, type BuilderState } from "../builder-state";
import type { AgentBuilderController } from "../use-agent-builder";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));
let suggested = {
  skills: [] as unknown[],
  tools: [] as string[],
  isLoading: false,
};
vi.mock(
  "@/routes/chatbot/components/skill-recommendations/use-skill-recommendations",
  () => ({
    useSkillRecommendations: () => ({
      ...suggested,
      isError: false,
    }),
  }),
);
vi.mock(
  "@/routes/chatbot/components/skill-recommendations/skill-recommendations",
  () => ({
    SkillRecommendations: () => <div>list</div>,
  }),
);

import { RecommendationsTurn } from "./recommendations-turn";

const renderTurn = (state: Partial<BuilderState>) => {
  const dispatch = vi.fn();
  render(
    <RecommendationsTurn
      {...({
        state: {
          ...initialBuilderState,
          profile: createProfile("beauty", "vi"),
          chatbotId: "c1",
          ...state,
        },
        dispatch,
      } as unknown as AgentBuilderController)}
    />,
  );
  return dispatch;
};

describe("RecommendationsTurn", () => {
  it("passes on by itself when there is nothing to suggest", () => {
    suggested = { skills: [], tools: [], isLoading: false };
    const dispatch = renderTurn({});
    expect(dispatch).toHaveBeenCalledWith({ type: "recommended", added: -1 });
    expect(
      screen.queryByText("skillRecommendations.intro"),
    ).not.toBeInTheDocument();
  });

  it("shows the suggestions until answered", () => {
    suggested = { skills: [{ id: "t1" }], tools: [], isLoading: false };
    renderTurn({});
    expect(screen.getByText("list")).toBeInTheDocument();
  });

  it("keeps the answer in the thread", () => {
    suggested = { skills: [], tools: [], isLoading: false };
    renderTurn({ recommended: 0 });
    expect(
      screen.getByText("skillRecommendations.answerSkipped"),
    ).toBeInTheDocument();
  });

  it("says what it is doing while the suggestions load", () => {
    suggested = { skills: [], tools: [], isLoading: true };
    const dispatch = renderTurn({});
    expect(screen.getByText("skillRecommendations.intro")).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
