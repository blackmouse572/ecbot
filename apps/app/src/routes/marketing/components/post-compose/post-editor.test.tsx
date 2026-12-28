import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  toPlainDoc,
  toPlainText,
} from "@/components/common/plain-text-editor/utils";
import {
  activeFormats,
  listSelection,
  styleSelection,
} from "./post-editor-commands";
import { PostEditor } from "./post-editor";

const editorWith = (text: string) =>
  new Editor({ extensions: [StarterKit], content: toPlainDoc(text) });

describe("post editor tools", () => {
  it("bolds the selected words only, and shows Bold as on", () => {
    const editor = editorWith("Hộp quà Tết giảm 15%");
    // "Tết", after the paragraph's opening position.
    editor.commands.setTextSelection({ from: 9, to: 12 });
    styleSelection(editor, "bold");

    const text = toPlainText(editor.getJSON());
    expect(text.startsWith("Hộp quà ")).toBe(true);
    expect(text.endsWith(" giảm 15%")).toBe(true);
    expect(text).not.toContain("Tết");
    expect(activeFormats(editor.state).bold).toBe(true);

    styleSelection(editor, "bold");
    expect(toPlainText(editor.getJSON()).normalize("NFC")).toBe(
      "Hộp quà Tết giảm 15%",
    );
  });

  it("turns the selected lines into a numbered list", () => {
    const editor = editorWith("Serum\nKem dưỡng\nSữa rửa mặt");
    editor.commands.selectAll();
    listSelection(editor, "number");

    expect(toPlainText(editor.getJSON())).toBe(
      "1. Serum\n2. Kem dưỡng\n3. Sữa rửa mặt",
    );
    expect(activeFormats(editor.state).number).toBe(true);
  });
});

describe("PostEditor", () => {
  it("shows the tools, the photos, the count and colours hashtags", () => {
    const onAddPhoto = vi.fn();
    render(
      <TooltipProvider>
        <PostEditor
          value="Hộp quà Tết #quatet moc.vn/tet"
          onChange={vi.fn()}
          onBlur={vi.fn()}
          label="Post"
          onAddPhoto={onAddPhoto}
          status={<span>311 characters left on Threads</span>}
        >
          <span>photos</span>
        </PostEditor>
      </TooltipProvider>,
    );

    for (const name of [
      "Bold",
      "Italic",
      "Strikethrough",
      "Bullet list",
      "Numbered list",
    ]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    screen.getByRole("button", { name: "Add photos" }).click();
    expect(onAddPhoto).toHaveBeenCalled();
    expect(screen.getByText("photos")).toBeTruthy();
    expect(screen.getByText("311 characters left on Threads")).toBeTruthy();
    const links = [
      ...screen
        .getByRole("textbox", { name: "Post" })
        .querySelectorAll(".text-ui-fg-interactive"),
    ].map((node) => node.textContent);
    expect(links).toEqual(["#quatet", "moc.vn/tet"]);
  });
});
