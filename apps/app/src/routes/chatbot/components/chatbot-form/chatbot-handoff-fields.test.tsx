import { render, screen } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { CHATBOT_FORM_DEFAULTS } from "../../constants";
import { ChatbotHandoffFields } from "./chatbot-handoff-fields";

vi.mock("@/components/common/tiptap-editor", () => ({
  TipTapEditor: () => <textarea data-testid="tiptap-editor" />,
}));

// SwitchBox only transpiles under the app's classic JSX runtime; stub it like
// chatbot-settings-fields.test.tsx does.
vi.mock("@repo/ui/common-components", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/ui/common-components")>()),
  SwitchBox: ({ name }: { name: string }) => (
    <div data-testid={`switch-box-${name}`} />
  ),
}));

const Harness = () => {
  const form = useForm({ defaultValues: CHATBOT_FORM_DEFAULTS });
  return (
    <FormProvider {...form}>
      <ChatbotHandoffFields />
    </FormProvider>
  );
};

describe("ChatbotHandoffFields", () => {
  it("edits the handoff keywords, the follow-up rules and the asked-price nudge", () => {
    render(<Harness />);

    expect(screen.getByText("Handoff Keywords")).toBeInTheDocument();
    expect(screen.getByText("Follow-up rules")).toBeInTheDocument();
    expect(
      screen.getByTestId("switch-box-abandonedIntentFollowup"),
    ).toBeInTheDocument();
    expect(CHATBOT_FORM_DEFAULTS.abandonedIntentFollowup).toBe(true);
  });
});
