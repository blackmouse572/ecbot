import { TooltipProvider } from "@medusajs/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";

const { state } = vi.hoisted(() => ({
  state: {
    providers: [
      {
        id: "p1",
        slug: "may-chu-vllm",
        name: "vLLM Đà Nẵng",
        kind: "OPENAI_COMPATIBLE",
        keyLast4: "a1b2",
        status: "OK",
      },
    ],
    features: [
      {
        job: "CHAT_MODEL",
        state: "ON",
        model: "may-chu-vllm:qwen3-32b",
        provider: "may-chu-vllm",
      },
      {
        job: "CLASSIFIER_MODEL",
        state: "ON",
        model: "may-chu-vllm:qwen3-8b",
        provider: "may-chu-vllm",
      },
      {
        job: "EXTRACT_MODEL",
        state: "ON",
        model: "may-chu-vllm:qwen3-8b",
        provider: "may-chu-vllm",
      },
      { job: "VISION_MODEL", state: "OFF", reason: "NO_PROVIDER" },
      { job: "DECISION_MODEL", state: "FALLBACK", reason: "NO_OPENROUTER" },
      { job: "KNOWLEDGE_SEARCH", state: "FALLBACK", reason: "NO_OPENROUTER" },
    ],
  },
}));

vi.mock("@/hooks/api/ai-providers", () => ({
  useAiProviders: () => ({
    providers: state.providers,
    ready: true,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useAiFeatures: () => ({
    features: state.features,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useAiJobModels: () => ({ groups: [], isLoading: false }),
  useUpdateAiJobModel: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateAiProvider: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateAiProvider: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteAiProvider: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { ServerAi } from "./server-ai";

const renderPage = () =>
  render(
    <TooltipProvider>
      <ServerAi />
    </TooltipProvider>,
  );

const row = (name: string) =>
  screen.getByText(name).closest("li") as HTMLElement;

describe("ServerAi", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("lists the providers this server uses", () => {
    renderPage();

    expect(screen.getByText("vLLM Đà Nẵng")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Thêm nhà cung cấp" }),
    ).toBeInTheDocument();
  });

  it("shows each feature as on, fallback or off", () => {
    renderPage();

    expect(row("Trả lời khách")).toHaveTextContent("Bật");
    expect(row("Đọc ảnh khách gửi")).toHaveTextContent("Tắt");
    expect(row("Tạo agent, chuyển cho nhân viên")).toHaveTextContent(
      "Dự phòng",
    );
    expect(row("Tìm trong kho kiến thức")).toHaveTextContent("Dự phòng");
  });

  it("gives working features a picker with the saved model", () => {
    renderPage();

    expect(
      within(row("Trả lời khách")).getByRole("combobox", {
        name: "Trả lời khách",
      }),
    ).toHaveValue("qwen3-32b");
  });

  it("names what a feature falls back to, and has no picker when off", () => {
    renderPage();

    const decision = row("Tạo agent, chuyển cho nhân viên");
    expect(decision).toHaveTextContent("qwen3-8b");
    expect(within(decision).queryByRole("combobox")).toBeNull();
    expect(row("Đọc ảnh khách gửi")).toHaveTextContent("Không có mô hình");
    expect(row("Tìm trong kho kiến thức")).toHaveTextContent(
      "Tìm theo từ khóa",
    );
  });

  it("never claims a fallback runs on a row that is off", async () => {
    state.features = state.features.map((row) =>
      row.job === "DECISION_MODEL" ? { ...row, state: "OFF" } : row,
    );
    renderPage();

    await userEvent.hover(
      within(row("Tạo agent, chuyển cho nhân viên")).getByText("Tắt"),
    );

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Chưa có nhà cung cấp nào làm được việc này.",
    );
  });
});
