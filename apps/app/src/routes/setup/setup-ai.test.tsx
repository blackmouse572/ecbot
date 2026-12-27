import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import type { AiProviderResponseDto } from "@/hooks/api/ai-providers";

const { state, create, update, remove, refetch, confirm } = vi.hoisted(() => ({
  state: {
    providers: [] as AiProviderResponseDto[],
    ready: false,
    applies: true,
    isError: false,
  },
  create: vi.fn(async (_body: unknown) => undefined),
  update: vi.fn(async (_input: unknown) => undefined),
  remove: vi.fn(async (_id: string) => undefined),
  refetch: vi.fn(),
  confirm: vi.fn(async () => true),
}));
const logout = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/api/auth", () => ({ useLogout: () => logout }));

vi.mock("@medusajs/ui", async () => ({
  ...(await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui")),
  usePrompt: () => confirm,
}));

vi.mock("@/hooks/api/ai-providers", () => ({
  useAiProviders: () => ({
    providers: state.providers,
    ready: state.ready,
    isLoading: false,
    isError: state.isError,
    refetch,
  }),
  useCreateAiProvider: () => ({ mutateAsync: create, isPending: false }),
  useUpdateAiProvider: () => ({ mutateAsync: update, isPending: false }),
  useDeleteAiProvider: () => ({ mutateAsync: remove, isPending: false }),
}));

vi.mock("@/hooks/use-ai-setup-required", () => ({
  useAiSetupRequired: () => ({
    isLoading: false,
    required: !state.ready,
    applies: state.applies,
  }),
}));

import { SetupAiPage } from "./setup-ai";

const claude: AiProviderResponseDto = {
  id: "p1",
  slug: "claude",
  name: "Claude",
  kind: "ANTHROPIC",
  source: "DATABASE",
  keyLast4: "7c2e",
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/setup/ai"]}>
      <Routes>
        <Route path="/setup/ai" element={<SetupAiPage />} />
        <Route path="/" element={<p>home page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const openDialog = () =>
  fireEvent.click(screen.getByRole("button", { name: "Thêm nhà cung cấp" }));

describe("SetupAiPage", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  beforeEach(() => {
    state.providers = [];
    state.ready = false;
    state.applies = true;
    state.isError = false;
    create.mockReset();
    update.mockReset();
    remove.mockReset();
    refetch.mockReset();
    confirm.mockReset();
    confirm.mockResolvedValue(true);
  });

  it("keeps Tiếp tục locked until the AI can reply", () => {
    renderPage();

    expect(screen.getByText("Chưa có nhà cung cấp nào")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
  });

  it("lists saved providers with the last four characters of their key", () => {
    state.providers = [claude];
    state.ready = true;
    renderPage();

    expect(screen.getByText("Claude")).toBeInTheDocument();
    expect(screen.getByText("…7c2e")).toBeInTheDocument();
    expect(screen.getByText("Dùng được")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    expect(screen.getByText("home page")).toBeInTheDocument();
  });

  it("adds a provider: pick the kind, enter the key, Lưu tests and saves", async () => {
    renderPage();
    openDialog();

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Claude/ }));
    fireEvent.change(await within(dialog).findByLabelText(/Khóa API/), {
      target: { value: " sk-ant-123 " },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        kind: "ANTHROPIC",
        apiKey: "sk-ant-123",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("asks an OpenAI-compatible service for its name and address, key optional", async () => {
    renderPage();
    openDialog();

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Dịch vụ khác/ }),
    );
    fireEvent.click(await within(dialog).findByRole("button", { name: "Lưu" }));
    expect(await within(dialog).findByText("Nhập tên.")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Tên"), {
      target: { value: "DeepSeek" },
    });
    fireEvent.change(within(dialog).getByLabelText("Địa chỉ API"), {
      target: { value: "https://api.deepseek.com/v1" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        kind: "OPENAI_COMPATIBLE",
        name: "DeepSeek",
        baseUrl: "https://api.deepseek.com/v1",
      }),
    );
  });

  it("keeps the dialog open with the reason under the key when the provider refuses it", async () => {
    create.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { statusCode: 8701, message: "Nhà cung cấp từ chối khóa này." },
      },
    });
    renderPage();
    openDialog();

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^OpenAI/ }));
    fireEvent.change(await within(dialog).findByLabelText(/Khóa API/), {
      target: { value: "sk-wrong" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(
      await within(dialog).findByText("Nhà cung cấp từ chối khóa này."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("goes back to the kinds from the form", async () => {
    renderPage();
    openDialog();

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Google AI/ }));
    const back = await within(dialog).findAllByRole("button", {
      name: "Quay lại",
    });
    fireEvent.click(back[back.length - 1]);

    expect(
      await within(dialog).findByText("Chọn nơi bạn có khóa API."),
    ).toBeInTheDocument();
  });

  it("asks Cloudflare for its account ID and Bedrock for its region", async () => {
    renderPage();
    openDialog();

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Cloudflare AI/ }),
    );
    expect(
      await within(dialog).findByLabelText("Account ID"),
    ).toBeInTheDocument();
    // The arrow in the header; the footer button goes back too.
    fireEvent.click(
      within(dialog).getAllByRole("button", { name: "Quay lại" })[0],
    );
    fireEvent.click(
      await within(dialog).findByRole("button", { name: /AWS Bedrock/ }),
    );
    expect(
      await within(dialog).findByLabelText("Vùng AWS"),
    ).toBeInTheDocument();
  });

  it("sends anyone who doesn't set up the server home", () => {
    state.applies = false;
    renderPage();

    expect(screen.getByText("home page")).toBeInTheDocument();
  });

  it("says the list didn't load and offers Thử lại, instead of an empty list", () => {
    state.isError = true;
    renderPage();

    expect(
      screen.queryByText("Chưa có nhà cung cấp nào"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Chưa tải được danh sách nhà cung cấp."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("takes names up to 80 characters and only http or https addresses, like the API", async () => {
    renderPage();
    openDialog();

    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Dịch vụ khác/ }),
    );
    fireEvent.change(await within(dialog).findByLabelText("Tên"), {
      target: { value: "a".repeat(80) },
    });
    fireEvent.change(within(dialog).getByLabelText("Địa chỉ API"), {
      target: { value: "ftp://models.example.com" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(
      await within(dialog).findByText(
        "Nhập địa chỉ bắt đầu bằng https:// hoặc http://.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/Tên tối đa/)).not.toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("changes a saved key: opens on the form and sends the key without the kind", async () => {
    state.providers = [claude];
    state.ready = true;
    renderPage();

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Thao tác với Claude" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sửa khóa" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Sửa khóa Claude")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Khóa API/), {
      target: { value: "sk-ant-new" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        id: "p1",
        body: { apiKey: "sk-ant-new" },
      }),
    );
  });

  it("deletes a provider only after the owner confirms", async () => {
    state.providers = [claude];
    state.ready = true;
    renderPage();

    const user = userEvent.setup();
    const openMenu = async () => {
      await user.click(
        screen.getByRole("button", { name: "Thao tác với Claude" }),
      );
      await user.click(await screen.findByRole("menuitem", { name: "Xóa" }));
    };

    confirm.mockResolvedValueOnce(false);
    await openMenu();
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(remove).not.toHaveBeenCalled();

    await openMenu();
    await waitFor(() => expect(remove).toHaveBeenCalledWith("p1"));
  });

  // jsdom runs no CSS animations, so the exit itself is checked in the browser.
  it("starts on the kinds each time the dialog opens", async () => {
    renderPage();
    openDialog();

    let dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Claude/ }));
    await within(dialog).findByLabelText(/Khóa API/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    openDialog();
    dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Chọn nơi bạn có khóa API."),
    ).toBeInTheDocument();
  });

  it("lets an owner with no key at hand sign out", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    expect(logout).toHaveBeenCalled();
  });
});
