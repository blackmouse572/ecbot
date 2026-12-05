import { createProfile, type AgentProfile } from "@repo/agent-blueprint";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { initialBuilderState } from "../builder-state";
import type { AgentBuilderController } from "../use-agent-builder";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

import { ActivationAsk } from "./activation-ask";

const renderAsk = (profile: AgentProfile) =>
  render(
    <ActivationAsk
      {...({
        state: { ...initialBuilderState, profile, chatbotId: "c1" },
        dispatch: vi.fn(),
        finish: vi.fn(),
        finishing: false,
      } as unknown as AgentBuilderController)}
    />,
  );

// The builder now asks how the agent talks; the last step only turns it on.
describe("ActivationAsk", () => {
  it("offers to activate now or later", () => {
    renderAsk(createProfile("beauty", "vi"));

    expect(screen.getByText("agentBuilder.ui.activateAsk")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "agentBuilder.ui.activateNow" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "agentBuilder.ui.activateLater" }),
    ).toBeInTheDocument();
  });
});
