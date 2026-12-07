import "@/i18n";
import i18n from "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

const createHttpTool = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/tools", () => ({
  useCreateHttpTool: () => ({ createHttpTool, isPending: false }),
  useTestInlineTool: () => ({ testTool: vi.fn() }),
}));
// The modal shell needs the router's modal context; the steps are the subject.
vi.mock("@/components/modals", async () => {
  const pass = ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  );
  const part = Object.assign(pass, {});
  return {
    useRouteModal: () => ({ handleSuccess: vi.fn() }),
    RouteFocusModal: Object.assign(pass, {
      Header: part,
      Title: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
      Description: ({ children }: { children?: React.ReactNode }) => (
        <>{children}</>
      ),
      Body: part,
      Footer: part,
    }),
  };
});

import { ToolNewHttp } from "./tool-new-http";

const renderIt = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={["/lumi/tools/new/http"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/tools/new/http"
            element={<ToolNewHttp />}
          />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );

describe("ToolNewHttp", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  it("walks the three steps and creates the tool from the last", async () => {
    createHttpTool.mockResolvedValue({ data: { data: { id: "t-1" } } });
    renderIt();

    // 1 · Công cụ làm gì: a blank name keeps the step.
    fireEvent.click(screen.getByRole("button", { name: "Tiếp theo" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Công cụ làm gì" }),
      ).toBeTruthy(),
    );

    fireEvent.change(screen.getByLabelText("Tên"), {
      target: { value: "Tra đơn" },
    });
    fireEvent.change(screen.getByLabelText("Mô tả"), {
      target: { value: "Tra trạng thái đơn" },
    });
    fireEvent.change(screen.getByLabelText("URL"), {
      target: { value: "https://api.kiotviet.vn/orders" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tiếp theo" }));

    // 2 · Thông tin bot cần: a table, with JSON only under Nâng cao.
    expect(
      await screen.findByRole("heading", { name: "Thông tin bot cần" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thêm thông tin" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Tên" }), {
      target: { value: "ma_don" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Bot hiểu là" }), {
      target: { value: "Mã đơn khách đọc" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "ma_don bắt buộc" }));
    expect(screen.queryByText(/"properties"/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tiếp theo" }));

    // 3 · Chạy thử, then create.
    expect(
      await screen.findByRole("heading", { name: "Chạy thử" }),
    ).toBeTruthy();
    // Moving to the test step must not save: its button turns into
    // "Tạo công cụ" in place.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(createHttpTool).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Tạo công cụ" }));

    await waitFor(() => expect(createHttpTool).toHaveBeenCalled());
    expect(createHttpTool.mock.calls[0][0]).toMatchObject({
      name: "Tra đơn",
      httpUrl: "https://api.kiotviet.vn/orders",
      inputSchema: { required: ["ma_don"] },
    });
  });
});
