import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlainTextEditor } from "./plain-text-editor";
import { toPlainDoc, toPlainText } from "./utils";

describe("plain text in the editor", () => {
  it("keeps every line, the empty ones and any {braces} as typed", () => {
    const text = "Hộp quà {Tết}\n\nGiảm 15%";
    expect(toPlainText(toPlainDoc(text))).toBe(text);
    expect(toPlainDoc("a\n\nb").content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "a" }] },
      { type: "paragraph", content: [] },
      { type: "paragraph", content: [{ type: "text", text: "b" }] },
    ]);
  });
});

describe("PlainTextEditor", () => {
  it("shows the post's lines in a labelled box, with the bar's actions", () => {
    render(
      <PlainTextEditor
        value={"Hộp quà Tết\nGiảm 15%"}
        onChange={vi.fn()}
        onBlur={vi.fn()}
        label="Nội dung"
        actions={<button type="button">AI</button>}
      />,
    );

    const box = screen.getByRole("textbox", { name: "Nội dung" });
    expect(box.querySelectorAll("p")).toHaveLength(2);
    expect(box.textContent).toBe("Hộp quà TếtGiảm 15%");
    expect(screen.getByRole("button", { name: "AI" })).toBeTruthy();
  });
});
