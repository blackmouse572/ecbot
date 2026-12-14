import "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { ChangelogEntryRow } from "./changelog-entry-row";
import type { ChangelogEntry } from "./types";

const entry: ChangelogEntry = {
  id: "2026-12-14-bulk-tag",
  date: "2026-12-14",
  kind: "new",
  text: {
    vi: { title: "Gắn nhãn hàng loạt", body: "Chọn nhiều khách rồi gắn nhãn." },
    en: { title: "Tag many customers", body: "Pick customers, then tag them." },
  },
};

const renderRow = (value: ChangelogEntry) =>
  render(
    <MemoryRouter>
      <ul>
        <ChangelogEntryRow entry={value} unread={false} onNavigate={() => {}} />
      </ul>
    </MemoryRouter>,
  );

describe("ChangelogEntryRow", () => {
  it("shows the cover picture above the title when the entry has one", () => {
    const { container } = renderRow({
      ...entry,
      cover: "/covers/bulk-tag.webp",
    });

    const cover = container.querySelector("img");
    expect(cover).toHaveAttribute("src", "/covers/bulk-tag.webp");
    expect(cover).toHaveAttribute("alt", "");
    expect(screen.getByText("Tag many customers")).toBeInTheDocument();
  });

  it("shows no picture without a cover", () => {
    const { container } = renderRow(entry);
    expect(container.querySelector("img")).toBeNull();
  });
});
