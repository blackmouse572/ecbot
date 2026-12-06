import { createProfile } from "@repo/agent-blueprint";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialBuilderState, type BuilderState } from "../builder-state";
import type { AgentBuilderController } from "../use-agent-builder";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: { list?: string }) =>
      o?.list ? `${key}:${o.list}` : key,
  }),
}));

import { UsesTurn } from "./uses-turn";

const renderTurn = (state: Partial<BuilderState>) => {
  const dispatch = vi.fn();
  render(
    <UsesTurn
      {...({
        state: {
          ...initialBuilderState,
          profile: createProfile("ecommerce", "vi"),
          chatbotId: "c1",
          ...state,
        },
        dispatch,
      } as unknown as AgentBuilderController)}
    />,
  );
  return dispatch;
};

describe("UsesTurn", () => {
  it("sends the picked software and what the owner typed", () => {
    const dispatch = renderTurn({});
    fireEvent.click(screen.getByLabelText("KiotViet"));
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "sổ tay" },
    });
    fireEvent.click(screen.getByText("actions.next"));
    expect(dispatch).toHaveBeenCalledWith({
      type: "uses",
      uses: "KiotViet, sổ tay",
    });
  });

  it("sends nothing named when skipped", () => {
    const dispatch = renderTurn({});
    fireEvent.click(screen.getByText("actions.skip"));
    expect(dispatch).toHaveBeenCalledWith({ type: "uses", uses: "" });
  });

  it("is not asked of a personal assistant", () => {
    const dispatch = renderTurn({
      profile: createProfile("personal_email", "vi"),
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "uses", uses: "" });
    expect(screen.queryByText("skillRecommendations.usesAsk")).toBeNull();
  });

  it("keeps the answer in the thread", () => {
    renderTurn({ uses: "KiotViet" });
    expect(
      screen.getByText("skillRecommendations.usesAnswer:KiotViet"),
    ).toBeInTheDocument();
  });
});
