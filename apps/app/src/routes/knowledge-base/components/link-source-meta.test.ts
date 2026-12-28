import i18n from "@/i18n";
import { describe, expect, it } from "vitest";
import { linkSourceMeta } from "./link-source-meta";

const t = i18n.getFixedT("vi");

describe("linkSourceMeta", () => {
  it("counts rows for an Airtable view", () => {
    expect(
      linkSourceMeta(
        {
          provider: "airtable",
          parts: [{ name: "Sản phẩm", rows: 1200 }],
          rows: 1200,
          words: 9000,
        },
        t,
        "vi",
      ),
    ).toBe("Airtable · 1.200 dòng");
  });

  it("counts tabs and rows for a sheet, words for a page", () => {
    expect(
      linkSourceMeta(
        {
          provider: "google_sheets",
          parts: [{ name: "Áo", rows: 3 }],
          rows: 3,
        },
        t,
        "vi",
      ),
    ).toBe("Google Sheets · 1 trang tính, 3 dòng");
    expect(
      linkSourceMeta(
        {
          provider: "onedrive_excel",
          parts: [{ name: "Quận 1", rows: 430 }],
          rows: 430,
        },
        t,
        "vi",
      ),
    ).toBe("Excel · 1 trang tính, 430 dòng");
    expect(
      linkSourceMeta({ provider: "onedrive_word", words: 4100 }, t, "vi"),
    ).toBe("Word · 4.100 chữ");
    expect(linkSourceMeta({ provider: "notion", words: 1240 }, t, "vi")).toBe(
      "Notion · 1.240 chữ",
    );
  });
});
