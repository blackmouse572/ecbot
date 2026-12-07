import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HttpToolTestStep } from "./http-tool-test-step";

vi.mock("@/components/common/note-textarea", () => ({
  NoteTextarea: (props: React.ComponentProps<"textarea">) => (
    <textarea {...props} />
  ),
}));

const rows = [
  { key: "code", type: "string", description: "Mã đơn", required: true },
  { key: "sdt", type: "string", description: "Số điện thoại" },
] as never;

const renderStep = (onRun = vi.fn()) => {
  render(
    <HttpToolTestStep
      method="GET"
      url="https://api.lumi.vn/orders/{code}"
      rows={rows}
      isTesting={false}
      result={null}
      onRun={onRun}
    />,
  );
  return onRun;
};

describe("HttpToolTestStep", () => {
  it("has a labelled box for each field and runs with what was typed", () => {
    const onRun = renderStep();

    fireEvent.change(screen.getByLabelText(/Mã đơn/), {
      target: { value: "DH-261205" },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/), {
      target: { value: "0903123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));

    expect(onRun).toHaveBeenCalledWith({
      code: "DH-261205",
      sdt: "0903123456",
    });
  });

  it("marks an empty required box and does not run", () => {
    const onRun = renderStep();

    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));

    expect(screen.getByText("Required")).toBeTruthy();
    expect(onRun).not.toHaveBeenCalled();
  });

  it("switches to JSON with the boxes' values, and back", () => {
    renderStep();
    fireEvent.change(screen.getByLabelText(/Mã đơn/), {
      target: { value: "DH-1" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Edit as JSON" }));
    const json = screen.getByLabelText("Request args (JSON)");
    expect((json as HTMLTextAreaElement).value).toContain('"code": "DH-1"');

    fireEvent.change(json, { target: { value: '{"code": "DH-2"}' } });
    fireEvent.click(screen.getByRole("button", { name: "Fill in each box" }));
    expect((screen.getByLabelText(/Mã đơn/) as HTMLInputElement).value).toBe(
      "DH-2",
    );
  });

  it("does not run from JSON while the address still needs a value", () => {
    const onRun = renderStep();

    fireEvent.click(screen.getByRole("button", { name: "Edit as JSON" }));
    fireEvent.change(screen.getByLabelText("Request args (JSON)"), {
      target: { value: '{"sdt": "0903"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));

    expect(screen.getByText(/Add code to the JSON/)).toBeTruthy();
    expect(onRun).not.toHaveBeenCalled();
  });

  it("keeps JSON args that have no box through a switch to the boxes and back", () => {
    const onRun = renderStep();

    fireEvent.click(screen.getByRole("button", { name: "Edit as JSON" }));
    fireEvent.change(screen.getByLabelText("Request args (JSON)"), {
      target: { value: '{"code": "DH-1", "lang": "vi"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: "Fill in each box" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit as JSON" }));

    expect(
      (screen.getByLabelText("Request args (JSON)") as HTMLTextAreaElement)
        .value,
    ).toContain('"lang": "vi"');
    fireEvent.click(screen.getByRole("button", { name: "Run Test" }));
    expect(onRun).toHaveBeenCalledWith({ code: "DH-1", lang: "vi" });
  });

  it("shows where the result will appear before a run", () => {
    renderStep();

    expect(
      screen.getByText("Not run yet. The result shows here."),
    ).toBeTruthy();
  });
});
