import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../../../../test/i18n";
import { TipTapEditor } from "./tiptap-editor";

describe("TipTapEditor", () => {
  it("shows every formatting button by default", async () => {
    renderWithProviders(<TipTapEditor value="" onChange={() => {}} />);
    expect(await screen.findByTitle("Bold")).toBeInTheDocument();
    expect(screen.getByTitle("Heading 2")).toBeInTheDocument();
    expect(screen.getByTitle("Quote")).toBeInTheDocument();
  });

  it("shows only the formatting the field allows", async () => {
    renderWithProviders(
      <TipTapEditor
        value=""
        onChange={() => {}}
        tools={["bold", "italic", "bulletList", "orderedList"]}
      />,
    );
    expect(await screen.findByTitle("Bold")).toBeInTheDocument();
    expect(screen.getByTitle("Numbered list")).toBeInTheDocument();
    expect(screen.queryByTitle("Heading 2")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Quote")).not.toBeInTheDocument();
    expect(screen.getByTitle("Undo")).toBeInTheDocument();
  });
});
