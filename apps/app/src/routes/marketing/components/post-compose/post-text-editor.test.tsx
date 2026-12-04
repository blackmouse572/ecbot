import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PostTextEditor } from "./post-text-editor";

describe("PostTextEditor", () => {
  it("shows the post's lines in a labelled box, with the bar's actions", () => {
    render(
      <PostTextEditor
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
