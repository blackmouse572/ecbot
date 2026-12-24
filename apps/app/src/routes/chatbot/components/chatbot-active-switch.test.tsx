import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  playSound: vi.fn(),
}));

vi.mock("@/hooks/api", () => ({
  useToggleChatbotActivate: () => ({ mutate: mocks.mutate, isPending: false }),
}));

vi.mock("@/modules/sound", () => ({ useUISound: () => mocks.playSound }));

import { ChatbotActiveSwitch } from "./chatbot-active-switch";

describe("ChatbotActiveSwitch", () => {
  beforeEach(() => {
    mocks.mutate.mockReset();
    mocks.playSound.mockReset();
  });

  it("says the state the agent is in", () => {
    render(<ChatbotActiveSwitch item={{ id: "a", status: "inactive" }} />);

    expect(screen.getByRole("switch", { name: "Inactive" })).not.toBeChecked();
  });

  it("turns an active agent off at once, without asking", () => {
    render(<ChatbotActiveSwitch item={{ id: "a", status: "active" }} />);

    fireEvent.click(screen.getByRole("switch", { name: "Active" }));

    expect(mocks.mutate).toHaveBeenCalledWith(
      { id: "a", active: false },
      expect.anything(),
    );
  });

  it("reads off for an archived agent, since it doesn't run either", () => {
    render(<ChatbotActiveSwitch item={{ id: "a", status: "archived" }} />);

    expect(screen.getByRole("switch")).not.toBeChecked();
  });

  it("plays the switch-on sound once an agent is on", () => {
    mocks.mutate.mockImplementation((_, options) => options.onSuccess());
    render(<ChatbotActiveSwitch item={{ id: "a", status: "inactive" }} />);

    fireEvent.click(screen.getByRole("switch"));

    expect(mocks.playSound).toHaveBeenCalledWith("toggle-on");
  });
});
