import { describe, expect, it } from "vitest";
import {
  buildToolQuestions,
  buildToolReasonsAsk,
  namedToolkits,
  pickTools,
  readToolReasons,
  toolCandidates,
  toolState,
} from "./suggest-tools";

const catalog = [
  { slug: "googlesheets", name: "Google Sheets", description: "Spreadsheets" },
  { slug: "excel", name: "Microsoft Excel", description: "Workbooks" },
  { slug: "kiotviet", name: "KiotViet", description: "Retail POS" },
  { slug: "gmail", name: "Gmail", description: "Email" },
  { slug: "googlecalendar", name: "Google Calendar", description: "Calendar" },
  { slug: "shop", name: "Shop", description: "Too short a name to match" },
  { slug: "github", name: "GitHub", description: "Code hosting" },
];

describe("namedToolkits", () => {
  it("finds the software the owner names, however it is written", () => {
    expect(
      namedToolkits("Tôi đang dùng kiot viet và google sheet", catalog),
    ).toEqual(["kiotviet", "googlesheets"]);
  });

  it("reads an Excel file as Excel and Google Sheets", () => {
    expect(namedToolkits("file Excel", catalog)).toEqual([
      "excel",
      "googlesheets",
    ]);
  });

  it("ignores short names that would match ordinary words", () => {
    expect(namedToolkits("shop online, chưa dùng gì", catalog)).toEqual([]);
  });

  it("finds Sapo, Pancake and Haravan, Sapo despite its short name", () => {
    const shops = [
      ...catalog,
      { slug: "sapo", name: "Sapo" },
      { slug: "pancake", name: "Pancake POS" },
      { slug: "haravan", name: "Haravan" },
    ];
    expect(namedToolkits("Bán trên SAPO, kho ở pancake pos", shops)).toEqual([
      "pancake",
      "sapo",
    ]);
    expect(namedToolkits("web Haravan", shops)).toEqual(["haravan"]);
  });

  it("only names toolkits the catalog has", () => {
    expect(namedToolkits("Sapo và Haravan", catalog)).toEqual([]);
  });
});

describe("toolCandidates", () => {
  it("puts the named ones first, then the usual shop tools the catalog has", () => {
    const out = toolCandidates(["kiotviet"], catalog);
    expect(out[0]).toBe("kiotviet");
    expect(out).toContain("googlesheets");
    expect(out).not.toContain("github");
    expect(out).not.toContain("shop");
  });
});

describe("toolState", () => {
  it("describes the shop, its jobs and what it uses", () => {
    const state = toolState({
      businessType: "ecommerce",
      goals: ["take_orders"],
      uses: "KiotViet",
    });
    expect(state).toContain("online shop");
    expect(state).toContain("Take orders");
    expect(state).toContain("KiotViet");
  });

  it("says when the owner uses nothing yet", () => {
    expect(
      toolState({ businessType: "beauty", goals: [], uses: "" }),
    ).toContain("nothing named");
  });
});

describe("buildToolQuestions", () => {
  it("asks one yes-or-no question per candidate", () => {
    const q = buildToolQuestions(["gmail"], catalog);
    expect(q.gmail).toEqual({
      type: "noul",
      instructions: expect.stringContaining("Gmail"),
    });
  });
});

describe("pickTools", () => {
  const answers = {
    gmail: { type: "noul" as const, noul: 0.8 },
    googlesheets: { type: "noul" as const, noul: 0.9 },
    googlecalendar: { type: "noul" as const, noul: 0.3 },
  };

  it("keeps the named ones first, then the likely ones by score", () => {
    expect(pickTools(answers, ["kiotviet"])).toEqual([
      "kiotviet",
      "googlesheets",
      "gmail",
    ]);
  });

  it("stops at four", () => {
    expect(pickTools(answers, ["a", "b", "c"])).toEqual([
      "a",
      "b",
      "c",
      "googlesheets",
    ]);
  });
});

describe("tool reasons", () => {
  it("asks for one line per tool in the owner's language", () => {
    const ask = buildToolReasonsAsk(["gmail"], catalog, "vi");
    expect(ask).toContain("Vietnamese");
    expect(ask).toContain("gmail");
  });

  it("reads one line per slug and drops the rest", () => {
    const text =
      "gmail: Gửi email xác nhận đơn\n- googlesheets: Ghi đơn vào bảng tính — tự động\nother: x";
    expect(readToolReasons(text, ["gmail", "googlesheets"])).toEqual({
      gmail: "Gửi email xác nhận đơn",
      googlesheets: "Ghi đơn vào bảng tính, tự động",
    });
  });
});
