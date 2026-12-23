import "@/i18n";
import { Form } from "@repo/ui/common-components";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  gaps: [] as { id: string; question: string }[],
  answered: [] as { gap: string; answer?: string }[],
  dismissed: [] as string[],
  failWith: null as unknown,
  handleSuccess: vi.fn(),
  conversation: "none" as string | undefined,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@medusajs/ui", async () => ({
  ...(await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui")),
  toast,
}));

vi.mock("@/hooks/api/knowledge-gaps", () => ({
  useKnowledgeGaps: (conversation?: string) => {
    api.conversation = conversation;
    return {
      // The list refetches after each answer: handled questions leave it.
      data: api.gaps.filter(
        (gap) =>
          !api.answered.some((a) => a.gap === gap.id) &&
          !api.dismissed.includes(gap.id),
      ),
      isLoading: false,
      isError: false,
    };
  },
  useAnswerKnowledgeGap: () => ({
    mutateAsync: async (input: { gap: string; answer?: string }) => {
      if (api.failWith) throw api.failWith;
      api.answered.push(input);
    },
    isPending: false,
  }),
  useDismissKnowledgeGap: () => ({
    mutateAsync: async ({ gap }: { gap: string }) => {
      api.dismissed.push(gap);
    },
    isPending: false,
  }),
}));

// The real editor is rich text, which jsdom can't drive.
vi.mock("@/components/common/tiptap-editor", () => ({
  TipTapEditor: ({
    value,
    onChange,
  }: {
    value: string;
    onChange: (value: string) => void;
  }) => (
    <textarea
      aria-label="answer"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess: api.handleSuccess }),
    RouteFocusModal: Object.assign(Pass, {
      Form: ({ form, children }: { form: never; children: ReactNode }) => (
        <Form {...(form as object)}>{children}</Form>
      ),
      Title: Pass,
      Header: Pass,
      Body: Pass,
      Footer: Pass,
      Close: Pass,
    }),
  };
});

import { KnowledgeGaps } from "./knowledge-gaps";

const renderForm = () =>
  render(
    <MemoryRouter>
      <KnowledgeGaps />
    </MemoryRouter>,
  );

const answer = (text: string) =>
  fireEvent.change(screen.getByLabelText("answer"), {
    target: { value: text },
  });

describe("KnowledgeGaps (Bổ sung kiến thức)", () => {
  it("asks every open question from Hôm nay, and only the chat's from a chat", () => {
    renderForm();
    expect(api.conversation).toBeUndefined();

    render(
      <MemoryRouter
        initialEntries={["/ws/conversations/conv-1/knowledge-gaps"]}
      >
        <Routes>
          <Route
            path="/:workspaceSlug/conversations/:id/knowledge-gaps"
            element={<KnowledgeGaps />}
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(api.conversation).toBe("conv-1");
  });

  beforeEach(() => {
    api.gaps = [
      { id: "g1", question: "Shop có giao ra Phú Quốc không?" },
      { id: "g2", question: "Có xuất hóa đơn VAT không?" },
    ];
    api.answered = [];
    api.dismissed = [];
    api.failWith = null;
    api.handleSuccess.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
  });

  it("steps through the questions, saving each answer", async () => {
    const { rerender } = renderForm();
    expect(screen.getByText("Question 1 / 2")).toBeTruthy();
    expect(
      screen.getByDisplayValue("Shop có giao ra Phú Quốc không?"),
    ).toBeTruthy();

    answer("Có ạ, 3 đến 5 ngày.");
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    await waitFor(() =>
      expect(api.answered).toEqual([
        { gap: "g1", answer: "Có ạ, 3 đến 5 ngày." },
      ]),
    );
    rerender(
      <MemoryRouter>
        <KnowledgeGaps />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Question 2 / 2")).toBeTruthy();
    expect(screen.getByDisplayValue("Có xuất hóa đơn VAT không?")).toBeTruthy();
    expect((screen.getByLabelText("answer") as HTMLTextAreaElement).value).toBe(
      "",
    );
    expect(api.handleSuccess).not.toHaveBeenCalled();
  });

  it("asks for an answer before saving", async () => {
    renderForm();
    answer("   ");
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    expect(await screen.findByText("Enter an answer")).toBeTruthy();
    expect(api.answered).toEqual([]);
  });

  it("skips a question for good and closes after the last one", async () => {
    api.gaps = [api.gaps[0]];
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));

    await waitFor(() => expect(api.dismissed).toEqual(["g1"]));
    expect(toast.success).toHaveBeenCalledWith("Question skipped");
    expect(api.handleSuccess).toHaveBeenCalled();
  });

  it("states the answer limit", async () => {
    renderForm();
    answer("a".repeat(2001));
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    expect(
      await screen.findByText("Keep the answer under 2000 characters"),
    ).toBeTruthy();
    expect(api.answered).toEqual([]);
  });

  it("shows the API's reason when saving fails", async () => {
    api.failWith = {
      response: { data: { message: "The agent has no knowledge base" } },
    };
    renderForm();
    answer("Có ạ.");
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "The agent has no knowledge base",
      ),
    );
    expect(api.handleSuccess).not.toHaveBeenCalled();
  });
});
