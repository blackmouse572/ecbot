import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUndoableDelete } from "./use-undoable-delete";

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock("@medusajs/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@medusajs/ui")>()),
  toast,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const rows = [{ id: "a" }, { id: "b" }];

let api: ReturnType<typeof useUndoableDelete>;
const Rows = () => {
  api = useUndoableDelete();
  return (
    <ul>
      {api.visible(rows).map((row) => (
        <li key={row.id}>{row.id}</li>
      ))}
    </ul>
  );
};
const deleteA = (commit: () => Promise<unknown>) =>
  act(() =>
    api.remove({ id: "a", message: "Deleted a", commit, failedMessage: "x" }),
  );
/** The toast's Hoàn tác button, rendered on its own. */
const undoButton = () => {
  render(toast.success.mock.calls[0][1].description);
  return screen.getByRole("button", { name: "actions.undo" });
};

beforeEach(() => {
  vi.useFakeTimers();
  toast.success.mockClear();
  toast.error.mockClear();
  toast.dismiss.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("useUndoableDelete", () => {
  it("hides the row at once and sends the delete after 10 seconds", async () => {
    const commit = vi.fn().mockResolvedValue(undefined);
    render(<Rows />, { wrapper: Provider });

    deleteA(commit);

    expect(screen.queryByText("a")).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith(
      "Deleted a",
      expect.objectContaining({ duration: 10_000 }),
    );
    expect(commit).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(commit).toHaveBeenCalledOnce();
    expect(screen.queryByText("a")).not.toBeInTheDocument();
  });

  it("brings the row back and sends nothing on Hoàn tác", async () => {
    const commit = vi.fn();
    render(<Rows />, { wrapper: Provider });

    deleteA(commit);
    fireEvent.click(undoButton());
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(screen.getByText("a")).toBeInTheDocument();
    expect(commit).not.toHaveBeenCalled();
  });

  it("offers Hoàn tác as the toast's primary button and closes the toast", () => {
    render(<Rows />, { wrapper: Provider });

    deleteA(vi.fn());
    const button = undoButton();

    expect(button.className).toContain("bg-ui-button-inverted");
    fireEvent.click(button);
    expect(toast.dismiss).toHaveBeenCalledWith(
      toast.success.mock.calls[0][1].id,
    );
  });

  it("brings the row back when the delete fails", async () => {
    render(<Rows />, { wrapper: Provider });

    deleteA(() => Promise.reject(new Error("down")));
    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(screen.getByText("a")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("x");
  });
});
